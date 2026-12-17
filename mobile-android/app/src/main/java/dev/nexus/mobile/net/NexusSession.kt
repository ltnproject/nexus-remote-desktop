package dev.nexus.mobile.net

import android.content.Context
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpReceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceViewRenderer
import org.webrtc.VideoTrack

/**
 * Owns a single peer connection. Signalling is injected; this class only wires
 * tracks and data channels. Channel names and framing match shared-protocol.
 */
class NexusSession(private val context: Context) {
    private var factory: PeerConnectionFactory? = null
    private var peer: PeerConnection? = null
    var renderer: SurfaceViewRenderer? = null
    private var remoteVideo: VideoTrack? = null

    fun start(renderer: SurfaceViewRenderer, onState: (String) -> Unit) {
        this.renderer = renderer
        val egl = EglBase.create()
        renderer.init(egl.eglBaseContext, null)

        val encoder = DefaultVideoEncoderFactory(egl.eglBaseContext, true, true)
        val decoder = DefaultVideoDecoderFactory(egl.eglBaseContext)
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(context)
                .setEnableInternalTracer(false)
                .createInitializationOptions()
        )
        val created = PeerConnectionFactory.builder()
            .setVideoEncoderFactory(encoder)
            .setVideoDecoderFactory(decoder)
            .createPeerConnectionFactory()
        factory = created

        val config = PeerConnection.RTCConfiguration(emptyList()).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            bundlePolicy = PeerConnection.BundlePolicy.MAXBUNDLE
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
        }

        peer = created.createPeerConnection(config, object : PeerConnection.Observer {
            override fun onIceCandidate(candidate: IceCandidate) = Unit
            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>) = Unit
            override fun onSignalingChange(state: PeerConnection.SignalingState) =
                onState("signaling:$state")
            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState) =
                onState("ice:$state")
            override fun onIceConnectionReceivingChange(receiving: Boolean) = Unit
            override fun onIceGatheringChange(state: PeerConnection.IceGatheringState) = Unit
            override fun onAddStream(stream: MediaStream) = Unit
            override fun onRemoveStream(stream: MediaStream) = Unit
            override fun onDataChannel(channel: DataChannel) = Unit
            override fun onRenegotiationNeeded() = Unit
            override fun onAddTrack(receiver: RtpReceiver, streams: Array<out MediaStream>) {
                val track = receiver.track()
                if (track is VideoTrack) {
                    remoteVideo = track
                    track.addSink(renderer)
                }
            }
        })

        created.createDataChannel("nexus-input", orderedChannel())
        created.createDataChannel("nexus-file", unorderedChannel())
        created.createDataChannel("nexus-clipboard", orderedChannel())
        created.createDataChannel("nexus-terminal", orderedChannel())
        created.createDataChannel("nexus-control", orderedChannel())
    }

    private fun orderedChannel() = DataChannel.Init().apply { ordered = true }
    private fun unorderedChannel() = DataChannel.Init().apply { ordered = false }

    fun applyRemoteDescription(sdp: String) {
        val description = SessionDescription(SessionDescription.Type.ANSWER, sdp)
        peer?.setRemoteDescription(object : SdpObserver {
            override fun onCreateSuccess(p0: SessionDescription?) = Unit
            override fun onSetSuccess() = Unit
            override fun onCreateFailure(p0: String?) = Unit
            override fun onSetFailure(p0: String?) = Unit
        }, description)
    }

    fun addIceCandidate(sdpMid: String, sdpMLineIndex: Int, candidate: String) {
        peer?.addIceCandidate(IceCandidate(sdpMid, sdpMLineIndex, candidate))
    }

    fun stop() {
        remoteVideo?.removeSink(renderer)
        peer?.close()
        peer = null
        renderer?.release()
        factory?.dispose()
        factory = null
    }
}
