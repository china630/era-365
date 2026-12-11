package main

import (
	"fmt"
	"os"

	"era/desktop-shell/verifyexe"
)

func main() {
	if len(os.Args) < 3 {
		fmt.Fprintln(os.Stderr, "usage: verify-exe <path-to-exe> <expected-version>")
		os.Exit(2)
	}
	info, err := verifyexe.Verify(os.Args[1], os.Args[2])
	if err != nil {
		fmt.Fprintln(os.Stderr, "FAIL:", err)
		os.Exit(1)
	}
	fmt.Printf("OK Subsystem=%s version=%s hasIcon=%v size=%d\n",
		info.Subsystem, info.Version, info.HasIcon, info.Size)
}
