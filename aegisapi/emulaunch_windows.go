//go:build windows

package aegisapi

import "golang.org/x/sys/windows"

// platformDocumentsDir — известная папка «Документы» (учитывает перенос в OneDrive).
// The known Documents folder (follows a move to OneDrive).
func platformDocumentsDir() string {
	p, err := windows.KnownFolderPath(windows.FOLDERID_Documents, 0)
	if err != nil {
		return ""
	}
	return p
}
