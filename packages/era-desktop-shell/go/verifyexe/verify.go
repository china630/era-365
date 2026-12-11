// Package verifyexe checks a Windows GUI exe for subsystem, version, and an icon resource.
package verifyexe

import (
	"debug/pe"
	"fmt"
	"os"
)

// Info is the result of a successful check.
type Info struct {
	Subsystem string
	Version   string
	HasIcon   bool
	Size      int64
}

// Verify reads path and requires expectedVersion to appear in the binary.
// The version is an argument so each product passes its own release string.
func Verify(path, expectedVersion string) (Info, error) {
	if expectedVersion == "" {
		return Info{}, fmt.Errorf("expected version is required")
	}
	st, err := os.Stat(path)
	if err != nil {
		return Info{}, err
	}
	f, err := pe.Open(path)
	if err != nil {
		return Info{}, err
	}
	defer f.Close()
	info := Info{Size: st.Size()}
	switch oh := f.OptionalHeader.(type) {
	case *pe.OptionalHeader64:
		info.Subsystem = subsystemName(oh.Subsystem)
		if oh.Subsystem != 2 {
			return info, fmt.Errorf("subsystem=%d want IMAGE_SUBSYSTEM_WINDOWS_GUI (2)", oh.Subsystem)
		}
	case *pe.OptionalHeader32:
		info.Subsystem = subsystemName(oh.Subsystem)
		if oh.Subsystem != 2 {
			return info, fmt.Errorf("subsystem=%d want GUI (2)", oh.Subsystem)
		}
	default:
		return info, fmt.Errorf("no optional header")
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return info, err
	}
	if containsASCII(raw, expectedVersion) {
		info.Version = expectedVersion
	} else {
		return info, fmt.Errorf("version string %s not found in binary", expectedVersion)
	}
	info.HasIcon = hasIconDir(f) || containsASCII(raw, "ICON")
	if !info.HasIcon {
		return info, fmt.Errorf("icon resource not detected")
	}
	return info, nil
}

func subsystemName(v uint16) string {
	if v == 2 {
		return "GUI"
	}
	if v == 3 {
		return "Console"
	}
	return fmt.Sprintf("%d", v)
}

func containsASCII(b []byte, s string) bool {
	needle := []byte(s)
	if len(needle) == 0 {
		return false
	}
	for i := 0; i+len(needle) <= len(b); i++ {
		ok := true
		for j := 0; j < len(needle); j++ {
			if b[i+j] != needle[j] {
				ok = false
				break
			}
		}
		if ok {
			return true
		}
	}
	return false
}

func hasIconDir(f *pe.File) bool {
	for _, s := range f.Sections {
		if s.Name == ".rsrc" {
			return true
		}
	}
	return false
}
