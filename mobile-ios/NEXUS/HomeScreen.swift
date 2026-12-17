import SwiftUI

struct HomeScreen: View {
    @EnvironmentObject private var store: DeviceStore
    @Binding var showPairing: Bool
    @State private var quickConnect = ""
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                header
                greeting
                quickConnectCard
                devicesSection
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 28)
        }
        .background(Theme.base)
        .safeAreaInset(edge: .top) { Color.clear.frame(height: 4) }
    }

    private var header: some View {
        HStack(spacing: 10) {
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(Theme.accent)
                .frame(width: 38, height: 38)
                .overlay(Image(systemName: "display").foregroundStyle(.white))
            Text("NEXUS").font(.system(size: 19, weight: .semibold)).foregroundStyle(Theme.ink)
            Spacer()
            Label("Online", systemImage: "circle.fill")
                .font(.system(size: 11, weight: .medium))
                .foregroundStyle(Theme.ok)
                .padding(.horizontal, 9).padding(.vertical, 5)
                .background(Theme.ok.opacity(0.12), in: Capsule())
            Image(systemName: "bell").foregroundStyle(Theme.muted)
            Image(systemName: "gearshape").foregroundStyle(Theme.muted)
        }
        .padding(.top, 8)
    }

    private var greeting: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(Greeting.current()).font(.system(size: 30, weight: .bold)).foregroundStyle(Theme.ink)
            Text("Your devices are ready when you are.").font(.system(size: 13)).foregroundStyle(Theme.muted)
        }
    }

    private var quickConnectCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Quick Connect").font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.ink)
            Text("Enter a device ID, LAN IP or Tailscale IP.")
                .font(.system(size: 12)).foregroundStyle(Theme.muted)
            HStack(spacing: 8) {
                TextField("nxs-7F3A-21C9 or 192.168.1.42", text: $quickConnect)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .font(.system(size: 13))
                    .padding(.horizontal, 12).frame(height: 44)
                    .background(Theme.base.opacity(0.6), in: RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.line))
                Button(action: submit) {
                    Image(systemName: "arrow.right")
                        .frame(width: 44, height: 44)
                        .background(Theme.accent, in: RoundedRectangle(cornerRadius: 12))
                        .foregroundStyle(.white)
                }
                .accessibilityLabel("Connect to device")
            }
            if let error {
                Text(error).font(.system(size: 11.5)).foregroundStyle(Theme.danger)
            }
        }
        .padding(16)
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line))
    }

    private var devicesSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("My Devices").font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.ink)
                Spacer()
                Text("\(store.devices.filter(\.online).count) online").font(.system(size: 12)).foregroundStyle(Theme.muted)
            }
            ForEach(store.devices) { device in
                DeviceRow(device: device) {
                    store.connect(device, route: device.address.hasPrefix("100.") ? .tailscale : .lan)
                } onWake: {
                    Task { try? await WakeOnLan.send(mac: "AA:BB:CC:DD:EE:FF", broadcast: "255.255.255.255") }
                }
            }
        }
    }

    private func submit() {
        guard let device = store.device(matching: quickConnect) else {
            error = "No paired device matches that ID or address."
            return
        }
        error = nil
        store.connect(device, route: .lan)
    }
}

struct DeviceRow: View {
    let device: PairedDevice
    let onConnect: () -> Void
    let onWake: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                RoundedRectangle(cornerRadius: 12)
                    .fill(Theme.accent.opacity(0.12))
                    .frame(width: 40, height: 40)
                    .overlay(Image(systemName: "display").foregroundStyle(Theme.accent))
                VStack(alignment: .leading, spacing: 3) {
                    Text(device.name).font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.ink)
                    Text("\(device.platform) · \(device.address)")
                        .font(.system(size: 11.5)).foregroundStyle(Theme.muted)
                    HStack(spacing: 8) {
                        Text(device.online ? "Online" : "Offline")
                            .font(.system(size: 10.5, weight: .medium))
                            .foregroundStyle(device.online ? Theme.ok : Theme.muted)
                            .padding(.horizontal, 8).padding(.vertical, 3)
                            .background((device.online ? Theme.ok : Theme.muted).opacity(0.12), in: Capsule())
                        Text("Last active: \(device.lastActive)")
                            .font(.system(size: 10.5)).foregroundStyle(Theme.muted)
                    }
                }
                Spacer()
            }
            Button(action: device.online ? onConnect : onWake) {
                Text(device.online ? "Connect" : "Wake device")
                    .font(.system(size: 12.5, weight: .medium))
                    .frame(maxWidth: .infinity).frame(height: 40)
                    .background(device.online ? Theme.ink : Color.white.opacity(0.03), in: RoundedRectangle(cornerRadius: 12))
                    .foregroundStyle(device.online ? Theme.base : Theme.ink)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(device.online ? .clear : Theme.line))
            }
        }
        .padding(14)
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line))
    }
}

enum Greeting {
    static func current(_ date: Date = .now) -> String {
        let hour = Calendar.current.component(.hour, from: date)
        switch hour {
        case 5..<12: return "Good morning."
        case 12..<18: return "Good afternoon."
        default: return "Good evening."
        }
    }
}
