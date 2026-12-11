package version

// Version is the product version. It must match build/config.yml,
// build/windows/info.json, and the tray tooltip.
func Version() string { return "0.1.0" }

// TrayTooltip is the tray hint. It includes Version() so the four sources stay aligned.
func TrayTooltip() string { return "ERA F&B " + Version() }
