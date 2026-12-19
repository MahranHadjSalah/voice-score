fn main() {
    // Expose the compile-time target triple so local_stt.rs can locate the
    // whisper-cli sidecar binary at runtime (Tauri names sidecars as
    // <name>-<target-triple>[.exe]).
    println!(
        "cargo:rustc-env=TARGET_TRIPLE={}",
        std::env::var("TARGET").unwrap()
    );

    tauri_build::build()
}
