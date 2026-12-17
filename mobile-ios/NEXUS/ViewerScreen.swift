import SwiftUI

struct ViewerScreen: View {
    @EnvironmentObject private var store: DeviceStore
    let session: SessionHandle

    @State private var displayIndex = 0
    @State private var latency = 14
    @State private var fps = 58

    private let displays = ["Display 1", "Display 2", "Visual Studio Code"]

    var body: some View {
        VStack(spacing: 12) {
            header
            stage
            telemetry
            actionGrid
            statusBar
        }
        .padding(.horizontal, 12)
        .padding(.bottom, 8)
        .background(Theme.base.ignoresSafeArea())
        .onReceive(Timer.publish(every: 1.4, on: .main, in: .common).autoconnect()) { _ in
            latency = Int.random(in: 9...18)
            fps = Int.random(in: 54...60)
        }
        .task {
            await RemoteSession.shared.attach(device: session.device, route: session.route)
        }
    }

    private var header: some View {
        HStack(spacing: 10) {
            RoundedRectangle(cornerRadius: 12)
                .fill(Theme.accent.opacity(0.12))
                .frame(width: 38, height: 38)
                .overlay(Image(systemName: "display").foregroundStyle(Theme.accent))
            VStack(alignment: .leading, spacing: 1) {
                Text(session.device.name).font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.ink)
                Text("\(session.device.platform) · \(session.route.rawValue)")
                    .font(.system(size: 11)).foregroundStyle(Theme.muted)
                    .lineLimit(1)
            }
            Spacer(minLength: 4)
            Text("Connected")
                .font(.system(size: 10.5, weight: .medium))
                .foregroundStyle(Theme.ok)
                .padding(.horizontal, 8).padding(.vertical, 4)
                .background(Theme.ok.opacity(0.12), in: Capsule())
            Menu {
                ForEach(displays.indices, id: \.self) { index in
                    Button(displays[index]) { displayIndex = index }
                }
            } label: {
                HStack(spacing: 4) {
                    Image(systemName: "display")
                    Text(displays[displayIndex]).lineLimit(1)
                    Image(systemName: "chevron.down").font(.system(size: 9))
                }
                .font(.system(size: 11))
                .foregroundStyle(Theme.ink)
                .padding(.horizontal, 8).frame(height: 30)
                .background(Theme.panel, in: RoundedRectangle(cornerRadius: 9))
                .overlay(RoundedRectangle(cornerRadius: 9).stroke(Theme.line))
            }
        }
    }

    private var stage: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 16)
                .fill(LinearGradient(colors: [Theme.panel, Theme.base], startPoint: .topLeading, endPoint: .bottomTrailing))
            RoundedRectangle(cornerRadius: 16).stroke(Theme.line)
            VStack(spacing: 6) {
                Image(systemName: "display").font(.system(size: 26)).foregroundStyle(Theme.accent)
                Text("Remote Display").font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.ink)
                Text("1920 × 1080 · 60 FPS target").font(.system(size: 11)).foregroundStyle(Theme.muted)
            }
        }
        .frame(maxHeight: .infinity)
    }

    private var telemetry: some View {
        HStack {
            Text("Latency: **\(latency) ms**").foregroundStyle(Theme.muted)
            Spacer()
            Text("1080p • H.265 • \(fps) FPS").foregroundStyle(Theme.muted)
        }
        .font(.system(size: 11, design: .monospaced))
    }

    private var actionGrid: some View {
        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
            tile("keyboard", "Keyboard")
            tile("cursorarrow", "Mouse")
            tile("speaker.wave.2", "Audio")
            tile("arrow.up.left.and.arrow.down.right", "Fullscreen")
        }
    }

    private func tile(_ systemName: String, _ label: String) -> some View {
        VStack(spacing: 5) {
            Image(systemName: systemName).font(.system(size: 16))
            Text(label).font(.system(size: 11.5))
        }
        .foregroundStyle(Theme.ink)
        .frame(maxWidth: .infinity).frame(height: 58)
        .background(Theme.accent.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.accent.opacity(0.4)))
    }

    private var statusBar: some View {
        HStack {
            Label("Secure encrypted session", systemImage: "lock")
                .font(.system(size: 11)).foregroundStyle(Theme.muted)
            Spacer()
            Button("Disconnect") {
                Task { await RemoteSession.shared.stop() }
                store.disconnect()
            }
            .font(.system(size: 11.5, weight: .medium))
            .foregroundStyle(Theme.danger)
        }
    }
}
