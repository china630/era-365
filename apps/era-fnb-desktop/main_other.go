//go:build !windows

package main

import "fmt"

func run() {
	fmt.Println("ERA F&B desktop runs on Windows. Use build.ps1 on a Windows runner.")
}
