//go:build windows

package main

import (
	"embed"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"sync"

	"era/fnb-desktop/internal/app"
	"era/fnb-desktop/internal/version"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

func run() {
	exe, _ := os.Executable()
	exeDir := filepath.Dir(exe)
	_ = os.WriteFile(filepath.Join(exeDir, "portable.flag"), []byte("1\n"), 0o600)
	svc, err := app.Open(app.Options{
		Root:     exeDir,
		Settings: filepath.Join(exeDir, "settings.yaml"),
	})
	if err != nil {
		slog.Error("open", "err", err)
		os.Exit(1)
	}
	defer svc.Close()

	var winMu sync.Mutex
	var current *application.WebviewWindow
	var wailsApp *application.App

	openWindow := func() {
		winMu.Lock()
		defer winMu.Unlock()
		if current != nil {
			current.Show()
			current.Focus()
			return
		}
		if wailsApp == nil {
			return
		}
		w := wailsApp.Window.NewWithOptions(application.WebviewWindowOptions{
			Title:     "ERA F&B",
			Width:     1280,
			Height:    800,
			MinWidth:  1024,
			MinHeight: 600,
			URL:       "/",
		})
		w.RegisterHook(events.Common.WindowClosing, func(ev *application.WindowEvent) {
			action := svc.WindowCloseAction()
			if action == "hide_tray" {
				w.Hide()
				ev.Cancel()
				return
			}
			if action == "confirm_quit" || action == "require_manager_pin" {
				ev.Cancel()
				return
			}
		})
		current = w
	}

	wailsApp = application.New(application.Options{
		Name:        "ERA F&B",
		Description: "ERA F&B desktop",
		Services:    []application.Service{application.NewService(svc)},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "online.era365.fnbdesktop",
			OnSecondInstanceLaunch: func(application.SecondInstanceData) {
				openWindow()
			},
		},
		Windows: application.WindowsOptions{
			DisableQuitOnLastWindowClosed: true,
		},
	})
	if tray := wailsApp.SystemTray.New(); tray != nil {
		rebuild := func() {
			lang := svc.GetLanguage()
			menu := wailsApp.NewMenu()
			menu.Add(trayLabel(lang, "open")).OnClick(func(*application.Context) { openWindow() })
			menu.Add(trayLabel(lang, "quit")).OnClick(func(*application.Context) { svc.BeginQuit(); wailsApp.Quit() })
			tray.SetMenu(menu)
			tray.SetTooltip(version.TrayTooltip())
		}
		rebuild()
		tray.OnClick(func() { openWindow() })
	}
	openWindow()
	if err := wailsApp.Run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func trayLabel(lang, key string) string {
	az := map[string]string{"open": "Pəncərəni aç", "quit": "Proqramdan çıx"}
	ru := map[string]string{"open": "Открыть окно", "quit": "Выйти из программы"}
	en := map[string]string{"open": "Open window", "quit": "Quit"}
	table := az
	if lang == "ru" {
		table = ru
	}
	if lang == "en" {
		table = en
	}
	if v, ok := table[key]; ok {
		return v
	}
	return key
}
