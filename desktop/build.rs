fn main() {
    #[cfg(windows)]
    {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("icon.ico");
        res.set("ProductName", "Root — Лесная война");
        res.set("FileDescription", "Root — Лесная война (LAN & Стол)");
        if let Err(err) = res.compile() {
            panic!("Failed to compile Win32 icon resource: {err}");
        }
    }
}
