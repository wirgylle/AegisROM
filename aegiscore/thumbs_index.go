package aegiscore

import (
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Индекс обложек Libretro.
//
// Раньше список брался только со страницы thumbnails.libretro.com/<система>/Named_Boxarts/.
// Этот сервер медленный, режет частые запросы и часто отвечает 404/таймаутом: тогда вся консоль
// считалась «не найденной», а в журнале копились сотни ошибок. Теперь основной источник — те же
// картинки в репозиториях github.com/libretro-thumbnails: список файлов берётся одним запросом
// к GitHub API (дерево репозитория), сами картинки — с raw.githubusercontent.com. Список
// кэшируется на диске на 14 дней. Старый сервер остаётся запасным.
//
// Из дерева видно, какие типы есть у игры (Boxarts / Snaps / Titles / Logos), поэтому ссылки
// строятся только на существующие файлы — без запросов, которые заведомо дадут 404.
//
// Libretro thumbnail index.
//
// The list used to come only from thumbnails.libretro.com/<system>/Named_Boxarts/. That server is
// slow, rate-limits and often answers 404 or times out, so a whole console was "not found" and the
// log filled with errors. The primary source is now the same images in the github.com/libretro-thumbnails
// repositories: the file list is one GitHub API call (the repo tree), images come from
// raw.githubusercontent.com. The list is cached on disk for 14 days. The old server is the fallback.
//
// The tree shows which types a game has, so URLs are built only for files that exist (no sure 404s).

// Адреса можно подменить в тестах; пустой libretroGitHubAPIBase отключает GitHub.
// Overridable in tests; an empty libretroGitHubAPIBase disables GitHub.
var (
	libretroGitHubAPIBase = "https://api.github.com"
	libretroRawBase       = "https://raw.githubusercontent.com"
)

const libretroThumbsOrg = "libretro-thumbnails"

// libretroDiskCacheTTL — сколько список с диска считается свежим. / Disk list freshness.
var libretroDiskCacheTTL = 14 * 24 * time.Hour

var libretroDiskCacheDir string

// SetLibretroIndexCacheDir задаёт папку для кэша списков обложек ("" — без кэша на диске).
// SetLibretroIndexCacheDir sets the folder for the thumbnail list cache ("" disables it).
func SetLibretroIndexCacheDir(dir string) {
	cacheMu.Lock()
	libretroDiskCacheDir = dir
	cacheMu.Unlock()
}

// Источник списка. / Where a list came from.
const (
	thumbSourceGitHub   = "github"
	thumbSourceLibretro = "libretro"
)

// Типы картинок Libretro (папки в репозитории). / Libretro image types (repo folders).
const (
	ThumbBoxarts = "Named_Boxarts"
	ThumbSnaps   = "Named_Snaps"
	ThumbTitles  = "Named_Titles"
	ThumbLogos   = "Named_Logos"
)

var thumbTypes = []string{ThumbBoxarts, ThumbSnaps, ThumbTitles, ThumbLogos}

// libretroIndexData — что известно о системе: имена (без .png) по типам.
// Known nil-карта типа значит «неизвестно» (старый сервер даёт только Boxarts).
// libretroIndexData: names (no .png) per type. A nil map means "unknown" (the old server lists Boxarts only).
type libretroIndexData struct {
	Source    string                     `json:"source"`
	FetchedAt time.Time                  `json:"fetchedAt"`
	Types     map[string]map[string]bool `json:"-"`
	// Links — файлы-симлинки в репозитории: raw.githubusercontent отдаёт по ним текст, а не
	// картинку, поэтому их берём со старого сервера, который ссылки разворачивает.
	// Links: symlinked files; raw.githubusercontent serves their text, so those come from the old server.
	Links map[string]bool `json:"-"`
}

type libretroIndexDisk struct {
	Source    string              `json:"source"`
	FetchedAt time.Time           `json:"fetchedAt"`
	Types     map[string][]string `json:"types"`
	Links     []string            `json:"links,omitempty"`
}

var libretroIndexInfo = make(map[string]*libretroIndexData)

// LibretroRepoName: «Nintendo - Game Boy» → «Nintendo_-_Game_Boy» (имя репозитория на GitHub).
func LibretroRepoName(system string) string {
	return strings.ReplaceAll(strings.TrimSpace(system), " ", "_")
}

// thumbUnsafeChars — символы, которые Libretro заменяет на «_» в именах картинок.
// thumbUnsafeChars: characters Libretro replaces with "_" in image names.
var thumbUnsafeChars = regexp.MustCompile("[&*/:`<>?\\\\|\"]")

// SanitizeThumbName приводит имя рома к имени картинки Libretro.
func SanitizeThumbName(name string) string {
	return thumbUnsafeChars.ReplaceAllString(strings.TrimSpace(name), "_")
}

type ghTree struct {
	Tree []struct {
		Path string `json:"path"`
		Mode string `json:"mode"`
		Type string `json:"type"`
		SHA  string `json:"sha"`
	} `json:"tree"`
	Truncated bool `json:"truncated"`
}

func getGitHubTree(client *http.Client, treeURL string) (*ghTree, error) {
	req, err := http.NewRequest(http.MethodGet, treeURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "AegisROM")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		_, _ = io.Copy(io.Discard, resp.Body)
		if le := gitHubLimitFrom(resp); le != nil {
			return nil, *le
		}
		return nil, httpStatusError{resp.StatusCode}
	}
	var t ghTree
	if err := json.NewDecoder(resp.Body).Decode(&t); err != nil {
		return nil, err
	}
	return &t, nil
}

func newIndexData(source string) *libretroIndexData {
	d := &libretroIndexData{Source: source, FetchedAt: time.Now(), Types: map[string]map[string]bool{}, Links: map[string]bool{}}
	return d
}

// addPath разбирает путь «Named_Boxarts/Name.png». / Parses "Named_Boxarts/Name.png".
func (d *libretroIndexData) addPath(path, mode string) {
	slash := strings.IndexByte(path, '/')
	if slash <= 0 || !strings.HasSuffix(strings.ToLower(path), ".png") {
		return
	}
	typ, file := path[:slash], path[slash+1:]
	if strings.Contains(file, "/") {
		return
	}
	known := false
	for _, t := range thumbTypes {
		if t == typ {
			known = true
		}
	}
	if !known {
		return
	}
	name := file[:len(file)-4]
	if d.Types[typ] == nil {
		d.Types[typ] = map[string]bool{}
	}
	d.Types[typ][name] = true
	if mode == "120000" {
		d.Links[typ+"/"+name] = true
	}
}

// fetchGitHubIndex: одно дерево целиком; если GitHub его обрезал (очень большие системы),
// берём корень и каждую папку Named_* отдельно.
// fetchGitHubIndex: one recursive tree; if GitHub truncates it, list the root and each Named_* folder.
func fetchGitHubIndex(system string) (*libretroIndexData, error) {
	client := &http.Client{Timeout: libretroIndexTimeout}
	base := fmt.Sprintf("%s/repos/%s/%s/git/trees/", libretroGitHubAPIBase, libretroThumbsOrg, url.PathEscape(LibretroRepoName(system)))
	t, err := getGitHubTree(client, base+"HEAD?recursive=1")
	if err == nil && !t.Truncated {
		d := newIndexData(thumbSourceGitHub)
		for _, e := range t.Tree {
			if e.Type == "blob" {
				d.addPath(e.Path, e.Mode)
			}
		}
		return d, nil
	}
	if err != nil && !isRetryableIndexError(err) {
		// 404 (репозитория нет), лимит: по папкам будет то же самое. / Per folder would fail the same way.
		return nil, err
	}
	// Обрезано или ошибка сервера: у больших систем (PS2: Named_Boxarts_1024 удваивает дерево)
	// рекурсивное дерево GitHub отдаёт 500 или таймаут. Читаем корень и каждую папку Named_* отдельно.
	// Truncated or a server error: for big systems (PS2: Named_Boxarts_1024 doubles the tree) GitHub
	// answers the recursive tree with 500 or a timeout. Read the root and each Named_* folder instead.
	return fetchGitHubIndexByFolder(client, base)
}

// gitHubTreeRetry: один повтор при 5xx и сетевой ошибке. / One retry on 5xx and network errors.
func gitHubTreeRetry(client *http.Client, treeURL string) (*ghTree, error) {
	t, err := getGitHubTree(client, treeURL)
	if err != nil && isRetryableIndexError(err) {
		if _, limited := err.(GitHubLimitError); !limited {
			time.Sleep(libretroIndexRetryDelay)
			t, err = getGitHubTree(client, treeURL)
		}
	}
	return t, err
}

func fetchGitHubIndexByFolder(client *http.Client, base string) (*libretroIndexData, error) {
	var root *ghTree
	var err error
	// HEAD, затем имя ветки по умолчанию у libretro-thumbnails. / HEAD, then the default branch name.
	for _, ref := range []string{"HEAD", "master"} {
		root, err = gitHubTreeRetry(client, base+ref)
		if err == nil {
			break
		}
	}
	if err != nil {
		return nil, err
	}
	d := newIndexData(thumbSourceGitHub)
	for _, e := range root.Tree {
		if e.Type != "tree" || !isThumbType(e.Path) {
			continue
		}
		sub, err := gitHubTreeRetry(client, base+url.PathEscape(e.SHA))
		if err != nil {
			if len(d.Types) > 0 {
				// Часть типов уже есть (например, боксарты): лучше неполный список, чем никакого.
				// Some types are in (box art, say): a partial list beats none.
				continue
			}
			return nil, err
		}
		for _, f := range sub.Tree {
			if f.Type == "blob" {
				d.addPath(e.Path+"/"+f.Path, f.Mode)
			}
		}
	}
	return d, nil
}

func isThumbType(dir string) bool {
	for _, t := range thumbTypes {
		if t == dir {
			return true
		}
	}
	return false
}

func diskCachePath(system string) string {
	if libretroDiskCacheDir == "" {
		return ""
	}
	return filepath.Join(libretroDiskCacheDir, LibretroRepoName(system)+".json")
}

func loadIndexFromDisk(system string) *libretroIndexData {
	cacheMu.Lock()
	p := diskCachePath(system)
	cacheMu.Unlock()
	if p == "" {
		return nil
	}
	raw, err := os.ReadFile(p)
	if err != nil {
		return nil
	}
	var disk libretroIndexDisk
	if json.Unmarshal(raw, &disk) != nil || len(disk.Types) == 0 {
		return nil
	}
	d := newIndexData(disk.Source)
	d.FetchedAt = disk.FetchedAt
	for typ, names := range disk.Types {
		m := make(map[string]bool, len(names))
		for _, n := range names {
			m[n] = true
		}
		d.Types[typ] = m
	}
	for _, l := range disk.Links {
		d.Links[l] = true
	}
	return d
}

func saveIndexToDisk(system string, d *libretroIndexData) {
	cacheMu.Lock()
	p := diskCachePath(system)
	cacheMu.Unlock()
	if p == "" {
		return
	}
	disk := libretroIndexDisk{Source: d.Source, FetchedAt: d.FetchedAt, Types: map[string][]string{}}
	for typ, m := range d.Types {
		for n := range m {
			disk.Types[typ] = append(disk.Types[typ], n)
		}
	}
	for l := range d.Links {
		disk.Links = append(disk.Links, l)
	}
	raw, err := json.Marshal(disk)
	if err != nil {
		return
	}
	_ = os.MkdirAll(filepath.Dir(p), 0o755)
	tmp := p + ".tmp"
	if os.WriteFile(tmp, raw, 0o644) == nil {
		_ = os.Rename(tmp, p)
	}
}

// entries — все имена (любого типа) для поиска по названию. / All names of any type, for title search.
func (d *libretroIndexData) entries() []libretroEntry {
	seen := map[string]bool{}
	var out []libretroEntry
	for _, typ := range thumbTypes {
		for name := range d.Types[typ] {
			if seen[name] {
				continue
			}
			seen[name] = true
			clean := ExtractCleanTitle(name)
			toks := matchTokens(clean)
			out = append(out, libretroEntry{FileName: name, NormKey: BuildComparisonKey(clean), Tokens: toks, Nums: titleNumbers(toks)})
		}
	}
	return out
}

// has: есть ли картинка типа typ. Неизвестный тип (nil) — «может быть», ссылку строим.
// has: whether an image of type typ exists; an unknown type (nil) means "maybe", the URL is built.
func (d *libretroIndexData) has(typ, name string) bool {
	if d == nil {
		return true
	}
	m, ok := d.Types[typ]
	if !ok || m == nil {
		return d.Source != thumbSourceGitHub
	}
	return m[name]
}

// loadIndexData: диск (свежий) → GitHub → старый сервер → диск (устаревший).
// loadIndexData: fresh disk → GitHub → old server → stale disk.
func loadIndexData(system string) (*libretroIndexData, error) {
	disk := loadIndexFromDisk(system)
	if disk != nil && time.Since(disk.FetchedAt) < libretroDiskCacheTTL {
		return disk, nil
	}
	var ghErr error
	if libretroGitHubAPIBase != "" {
		d, err := fetchGitHubIndex(system)
		if err == nil && len(d.Types) > 0 {
			saveIndexToDisk(system, d)
			return d, nil
		}
		ghErr = err
		if se, ok := err.(httpStatusError); ok && se.code == http.StatusNotFound && disk == nil {
			// Репозитория нет — консоль Libretro не поддерживает; старый сервер её тоже не знает.
			// No repository: Libretro has no thumbnails for this console.
			return nil, err
		}
	}
	names, err := fetchLibretroListing(system)
	if err == nil && len(names) > 0 {
		d := newIndexData(thumbSourceLibretro)
		d.Types[ThumbBoxarts] = names
		// Логотипов у старого сервера почти нет — не угадываем. / Logos are rare there, not guessed.
		d.Types[ThumbLogos] = map[string]bool{}
		return d, nil
	}
	if disk != nil {
		return disk, nil
	}
	if err == nil {
		err = httpStatusError{http.StatusNotFound}
	}
	if ghErr == nil {
		// GitHub выключен (тесты): ошибка только старого сервера, как раньше.
		// GitHub disabled (tests): the old server's error alone, as before.
		return nil, err
	}
	// Оба адреса не дали список: в причине обе ошибки, чтобы было видно, что именно сломалось.
	// Both hosts failed: the reason carries both errors, so it is clear what broke.
	return nil, IndexLoadError{GitHub: ghErr, Server: err}
}

// IndexLoadError — список обложек не загрузился ни с GitHub, ни со старого сервера.
// Это всегда «нет связи», а не «консоль не поддерживается»: репозиторий на GitHub есть.
// IndexLoadError: the list loaded from neither GitHub nor the old server. Always a connection
// problem, never "console unsupported": the GitHub repository exists.
type IndexLoadError struct {
	GitHub error
	Server error
}

func (e IndexLoadError) Error() string {
	return "GitHub: " + DescribeNetError(e.GitHub) + "; thumbnails.libretro.com: " + DescribeNetError(e.Server)
}

// Answered: оба сервера ответили кодом — связь есть, ошибка на их стороне или в запросе.
// Answered: both servers replied with a status code — connected; the error is theirs or the request's.
func (e IndexLoadError) Answered() bool {
	return isHTTPAnswer(e.GitHub) && isHTTPAnswer(e.Server)
}

func isHTTPAnswer(err error) bool {
	var se httpStatusError
	var le GitHubLimitError
	return errors.As(err, &se) || errors.As(err, &le)
}

// GitHubLimitError — GitHub API без входа даёт 60 запросов в час на IP; лимит исчерпан.
// GitHubLimitError: the GitHub API allows 60 anonymous requests per hour per IP; used up.
type GitHubLimitError struct{ Reset time.Time }

func (e GitHubLimitError) Error() string {
	if e.Reset.IsZero() {
		return "исчерпан лимит запросов GitHub без входа (60 в час)"
	}
	return "исчерпан лимит запросов GitHub без входа (60 в час), снова можно в " + e.Reset.Local().Format("15:04")
}

// gitHubLimitFrom: 403/429 с X-RateLimit-Remaining: 0 — это лимит, а не запрет доступа.
// gitHubLimitFrom: a 403/429 with X-RateLimit-Remaining: 0 is the quota, not a denial.
func gitHubLimitFrom(resp *http.Response) *GitHubLimitError {
	if resp.StatusCode != http.StatusForbidden && resp.StatusCode != http.StatusTooManyRequests {
		return nil
	}
	if resp.Header.Get("X-RateLimit-Remaining") != "0" && resp.StatusCode != http.StatusTooManyRequests {
		return nil
	}
	e := &GitHubLimitError{}
	if sec, err := strconv.ParseInt(resp.Header.Get("X-RateLimit-Reset"), 10, 64); err == nil && sec > 0 {
		e.Reset = time.Unix(sec, 0)
	}
	return e
}

// DescribeNetError переводит сетевую ошибку Go в понятную причину: таймаут, нет соединения,
// DNS, сертификат, код ответа. / DescribeNetError turns a Go network error into a plain reason.
func DescribeNetError(err error) string {
	if err == nil {
		return "ok"
	}
	var se httpStatusError
	if errors.As(err, &se) {
		switch {
		case se.code == http.StatusNotFound:
			return "нет такого адреса (HTTP 404)"
		case se.code == http.StatusForbidden:
			return "доступ запрещён (HTTP 403)"
		case se.code >= 500:
			return fmt.Sprintf("ошибка на стороне сервера (HTTP %d)", se.code)
		}
		return se.Error()
	}
	var le GitHubLimitError
	if errors.As(err, &le) {
		return le.Error()
	}
	var ne net.Error
	if errors.As(err, &ne) && ne.Timeout() {
		return "нет ответа (таймаут)"
	}
	var dnsErr *net.DNSError
	if errors.As(err, &dnsErr) {
		return "адрес не найден (DNS): проверьте интернет"
	}
	var certErr *tls.CertificateVerificationError
	if errors.As(err, &certErr) {
		return "сертификат не принят (антивирус или прокси подменяет HTTPS)"
	}
	var opErr *net.OpError
	if errors.As(err, &opErr) {
		return "нет соединения (интернет, прокси, брандмауэр или антивирус)"
	}
	msg := err.Error()
	if len(msg) > 160 {
		msg = msg[:160]
	}
	return msg
}

// fetchLibretroListing — список Named_Boxarts со старого сервера (с одним повтором).
func fetchLibretroListing(system string) (map[string]bool, error) {
	names, err := fetchLibretroListingOnce(system)
	if err != nil && isRetryableIndexError(err) {
		time.Sleep(libretroIndexRetryDelay)
		names, err = fetchLibretroListingOnce(system)
	}
	return names, err
}

func fetchLibretroListingOnce(system string) (map[string]bool, error) {
	indexURL := fmt.Sprintf("%s/%s/Named_Boxarts/", libretroThumbnailsBase, url.PathEscape(system))
	client := &http.Client{Timeout: libretroIndexTimeout}
	resp, err := client.Get(indexURL)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, httpStatusError{resp.StatusCode}
	}
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	out := map[string]bool{}
	for _, m := range hrefPngRegex.FindAllStringSubmatch(string(body), -1) {
		if len(m) < 2 {
			continue
		}
		// PathUnescape, а не QueryUnescape: «+» в имени файла — это плюс, а не пробел.
		// PathUnescape, not QueryUnescape: "+" in a file name is a plus, not a space.
		decoded, err := url.PathUnescape(m[1])
		if err != nil {
			continue
		}
		decoded = decoded[strings.LastIndex(decoded, "/")+1:]
		out[strings.TrimSuffix(decoded, ".png")] = true
	}
	return out, nil
}

func indexInfo(system string) *libretroIndexData {
	cacheMu.Lock()
	defer cacheMu.Unlock()
	return libretroIndexInfo[system]
}

// LibretroMedia — ссылки на картинки одной игры; пустая строка — такой картинки нет.
// LibretroMedia: image URLs for one game; empty means the image does not exist.
type LibretroMedia struct {
	BoxArt string
	Snap   string
	Title  string
	Logo   string
}

func thumbURL(d *libretroIndexData, system, typ, name string) string {
	if !d.has(typ, name) {
		return ""
	}
	if d != nil && d.Source == thumbSourceGitHub {
		if !d.Links[typ+"/"+name] {
			return rawThumbURL(system, typ, name)
		}
		// Ссылка-симлинк («(Disc 1)», дубль региона): идём к настоящей картинке на GitHub.
		// Раньше такие картинки качались со старого сервера, который часто не отвечает, и у
		// многодисковых игр (FFVII) медиа не находилось.
		// A symlink ("(Disc 1)", a regional duplicate): go to the real image on GitHub. These used to
		// come from the old server, which often does not answer, so multi-disc games (FFVII) got nothing.
		if target := resolveThumbLink(d, system, typ, name); target != "" {
			return rawThumbURL(system, typ, target)
		}
	}
	return fmt.Sprintf("%s/%s/%s/%s", libretroThumbnailsBase, url.PathEscape(system), typ, url.PathEscape(name+".png"))
}

func rawThumbURL(system, typ, name string) string {
	return fmt.Sprintf("%s/%s/%s/HEAD/%s/%s", libretroRawBase, libretroThumbsOrg, url.PathEscape(LibretroRepoName(system)), typ, url.PathEscape(name+".png"))
}

var (
	thumbLinkMu      sync.Mutex
	thumbLinkTargets = map[string]string{}
	// thumbLinkClient — короткий таймаут: файл-ссылка весит десятки байт. / A link file is tens of bytes.
	thumbLinkClient = &http.Client{Timeout: 10 * time.Second}
)

// resolveThumbLink: имя настоящей картинки для ссылки или "" (не удалось). Сначала без сети:
// то же имя без «(Disc N)»; иначе читаем текст ссылки с raw.githubusercontent.com (кэш в памяти).
// resolveThumbLink: the real image name for a link, or "". First offline: the same name without
// "(Disc N)"; otherwise the link text is read from raw.githubusercontent.com (cached in memory).
func resolveThumbLink(d *libretroIndexData, system, typ, name string) string {
	real := func(n string) bool { return n != "" && d.Types[typ][n] && !d.Links[typ+"/"+n] }
	key := system + "|" + typ + "|" + name
	thumbLinkMu.Lock()
	if t, ok := thumbLinkTargets[key]; ok {
		thumbLinkMu.Unlock()
		return t
	}
	thumbLinkMu.Unlock()

	target := ""
	if noDisc := strings.TrimSpace(discParenRegex.ReplaceAllString(name, "")); noDisc != name && real(noDisc) {
		target = noDisc
	}
	if target == "" && libretroRawBase != "" {
		if resp, err := thumbLinkClient.Get(rawThumbURL(system, typ, name)); err == nil {
			body, _ := io.ReadAll(io.LimitReader(resp.Body, 2048))
			resp.Body.Close()
			if resp.StatusCode == http.StatusOK && len(body) < 1024 {
				t := strings.TrimSpace(string(body))
				t = t[strings.LastIndex(t, "/")+1:]
				if strings.HasSuffix(strings.ToLower(t), ".png") {
					t = t[:len(t)-4]
					if real(t) {
						target = t
					}
				}
			}
		}
	}
	thumbLinkMu.Lock()
	thumbLinkTargets[key] = target
	thumbLinkMu.Unlock()
	return target
}

var discParenRegex = regexp.MustCompile(`(?i)\s*\((?:disc|disk|cd)\s*\d{1,2}\)`)

// LibretroMediaURLs строит ссылки только на существующие картинки игры.
// LibretroMediaURLs builds URLs only for images that exist.
func LibretroMediaURLs(system, fileName string) LibretroMedia {
	if strings.TrimSpace(system) == "" || strings.TrimSpace(fileName) == "" {
		return LibretroMedia{}
	}
	d := indexInfo(system)
	if d == nil {
		// Индекс не загружен: Logos у большинства систем нет, их не угадываем.
		// No index loaded: most systems have no Logos, so they are not guessed.
		d = &libretroIndexData{Source: thumbSourceLibretro, Types: map[string]map[string]bool{ThumbLogos: {}}}
	}
	return LibretroMedia{
		BoxArt: thumbURL(d, system, ThumbBoxarts, fileName),
		Snap:   thumbURL(d, system, ThumbSnaps, fileName),
		Title:  thumbURL(d, system, ThumbTitles, fileName),
		Logo:   thumbURL(d, system, ThumbLogos, fileName),
	}
}

// exactFileMatch: имя рома (без расширения) совпало с именем картинки — самый точный признак,
// работает и для названий вроде «1942» или «E.T.», которые по словам не ищутся.
// exactFileMatch: the ROM file name equals an image name; works for "1942" or "E.T." too.
func exactFileMatch(system, fileStem string) string {
	stem := SanitizeThumbName(fileStem)
	if stem == "" {
		return ""
	}
	d := indexInfo(system)
	if d == nil {
		return ""
	}
	for _, typ := range thumbTypes {
		if d.Types[typ][stem] {
			return stem
		}
	}
	lower := strings.ToLower(stem)
	for _, typ := range thumbTypes {
		for n := range d.Types[typ] {
			if strings.ToLower(n) == lower {
				return n
			}
		}
	}
	return ""
}

// --- Прямая проверка картинки по имени файла, когда список не загрузился ---
// --- Direct image check by file name when the list did not load ---

var (
	probeMu    sync.Mutex
	probeCache = map[string]probeResult{}
	// rawDownUntil: raw.githubusercontent.com не отвечал — до этого времени не пробуем, чтобы
	// не ждать таймаут на каждом роме. / raw did not answer: skip until then, no per-ROM timeouts.
	rawDownUntil time.Time
	probeClient  = &http.Client{Timeout: 10 * time.Second}
)

type probeResult struct {
	media LibretroMedia
	name  string
}

// probeOne: есть ли картинка typ/name на raw.githubusercontent.com. Берём первые байты:
// PNG — картинка; короткий текст «…/Имя.png» — файл-ссылка, идём к цели.
// probeOne: whether typ/name exists on raw. First bytes: PNG is an image; a short "…/Name.png"
// text is a symlink, follow it. err != nil only on a network failure (not a 404).
func probeOne(system, typ, name string) (string, error) {
	get := func(n string) ([]byte, int, error) {
		req, err := http.NewRequest(http.MethodGet, rawThumbURL(system, typ, n), nil)
		if err != nil {
			return nil, 0, err
		}
		req.Header.Set("Range", "bytes=0-1023")
		resp, err := probeClient.Do(req)
		if err != nil {
			return nil, 0, err
		}
		defer resp.Body.Close()
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return body, resp.StatusCode, nil
	}
	body, code, err := get(name)
	if err != nil {
		return "", err
	}
	if code != http.StatusOK && code != http.StatusPartialContent {
		return "", nil
	}
	if strings.HasPrefix(string(body), "\x89PNG") {
		return rawThumbURL(system, typ, name), nil
	}
	t := strings.TrimSpace(string(body))
	if len(t) < 512 && strings.HasSuffix(strings.ToLower(t), ".png") && !strings.ContainsAny(t, "\n\x00") {
		target := strings.TrimSuffix(t[strings.LastIndex(t, "/")+1:], ".png")
		if b2, c2, err := get(target); err == nil && (c2 == http.StatusOK || c2 == http.StatusPartialContent) && strings.HasPrefix(string(b2), "\x89PNG") {
			return rawThumbURL(system, typ, target), nil
		}
	}
	return "", nil
}

// ProbeLibretroByFileName ищет картинки с точным именем файла рома без списка (боксарт,
// скриншот, титульный экран). Возвращает ссылки и имя или "" — не найдено / нет связи.
// ProbeLibretroByFileName looks for images named exactly like the ROM file, without the list.
func ProbeLibretroByFileName(system, fileStem string) (LibretroMedia, string) {
	name := SanitizeThumbName(fileStem)
	if libretroRawBase == "" || strings.TrimSpace(system) == "" || name == "" {
		return LibretroMedia{}, ""
	}
	key := system + "|" + name
	probeMu.Lock()
	if r, ok := probeCache[key]; ok {
		probeMu.Unlock()
		return r.media, r.name
	}
	if time.Now().Before(rawDownUntil) {
		probeMu.Unlock()
		return LibretroMedia{}, ""
	}
	probeMu.Unlock()

	var m LibretroMedia
	for _, typ := range []string{ThumbBoxarts, ThumbSnaps, ThumbTitles} {
		u, err := probeOne(system, typ, name)
		if err != nil {
			probeMu.Lock()
			rawDownUntil = time.Now().Add(libretroIndexRetryAfter)
			probeMu.Unlock()
			return LibretroMedia{}, ""
		}
		switch typ {
		case ThumbBoxarts:
			m.BoxArt = u
		case ThumbSnaps:
			m.Snap = u
		case ThumbTitles:
			m.Title = u
		}
		if typ == ThumbBoxarts && u == "" {
			// Нет боксарта — почти наверняка имя не то; остальные типы не проверяем.
			// No box art: the name is almost surely wrong; other types are not checked.
			break
		}
	}
	r := probeResult{media: m}
	if m.BoxArt != "" || m.Snap != "" || m.Title != "" {
		r.name = name
	}
	probeMu.Lock()
	probeCache[key] = r
	probeMu.Unlock()
	return r.media, r.name
}

// ResetLibretroFailures забывает прошлые сбои загрузки (кнопка «ещё раз», проверка связи).
// ResetLibretroFailures forgets earlier load failures (the "retry" button, connection check).
func ResetLibretroFailures() {
	cacheMu.Lock()
	libretroIndexFailures = make(map[string]indexFailure)
	cacheMu.Unlock()
	probeMu.Lock()
	rawDownUntil = time.Time{}
	for k, r := range probeCache {
		if r.name == "" {
			delete(probeCache, k)
		}
	}
	probeMu.Unlock()
}
