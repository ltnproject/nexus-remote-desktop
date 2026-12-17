import SwiftUI

@main
struct NEXUSApp: App {
    @StateObject private var store = DeviceStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .preferredColorScheme(.dark)
        }
    }
}

struct RootView: View {
    @EnvironmentObject private var store: DeviceStore
    @State private var showPairing = false

    var body: some View {
        ZStack {
            Theme.base.ignoresSafeArea()
            if let session = store.activeSession {
                ViewerScreen(session: session)
            } else {
                HomeScreen(showPairing: $showPairing)
            }
        }
        .sheet(isPresented: $showPairing) {
            PairingScreen()
                .environmentObject(store)
        }
        .tint(Theme.accent)
    }
}

enum Theme {
    static let base = Color(hex: 0x0B1020)
    static let panel = Color(hex: 0x141B2D)
    static let line = Color(hex: 0x1F2937)
    static let accent = Color(hex: 0x6366F1)
    static let ok = Color(hex: 0x34D399)
    static let danger = Color(hex: 0xF87171)
    static let ink = Color(hex: 0xE7EAF3)
    static let muted = Color(hex: 0x8B95AC)
}

extension Color {
    init(hex: UInt32) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: 1
        )
    }
}
