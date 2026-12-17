import SwiftUI

struct PairingScreen: View {
    @EnvironmentObject private var store: DeviceStore
    @Environment(\.dismiss) private var dismiss
    @State private var pin = "——————"
    @State private var route: TransportRoute = .lan

    private var device: PairedDevice? { store.devices.first(where: \.online) }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("Pair device").font(.system(size: 17, weight: .semibold))
                Spacer()
                Button { dismiss() } label: { Image(systemName: "xmark") }
                    .foregroundStyle(Theme.muted)
            }

            if let device {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Pairing code").font(.system(size: 10.5)).tracking(1.4).foregroundStyle(Theme.muted)
                    Text(pin).font(.system(size: 30, weight: .semibold, design: .monospaced)).foregroundStyle(Theme.ink)
                    Text("The host shows the same code. Approve only if they match.")
                        .font(.system(size: 11)).foregroundStyle(Theme.muted)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.base.opacity(0.6), in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line))

                Picker("Route", selection: $route) {
                    ForEach(TransportRoute.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                Text(device.fingerprint)
                    .font(.system(size: 10.5, design: .monospaced))
                    .foregroundStyle(Theme.muted)

                Button {
                    store.connect(device, route: route)
                    dismiss()
                } label: {
                    Label("Approve & connect", systemImage: "checkmark")
                        .frame(maxWidth: .infinity).frame(height: 44)
                        .background(Theme.accent, in: RoundedRectangle(cornerRadius: 12))
                        .foregroundStyle(.white)
                }
            }

            Spacer()
        }
        .padding(18)
        .background(Theme.base.ignoresSafeArea())
        .task {
            // The real PIN arrives from the host over the TLS signaling channel.
            let secret = Data((0..<32).map { _ in UInt8.random(in: 0...255) })
            pin = PairingCode.derive(secret: secret, counter: 1)
        }
    }
}
