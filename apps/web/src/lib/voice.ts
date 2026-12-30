import { VOICE_MAX_DISTANCE } from "./config";

export interface VoicePeer {
  userId: string;
  pc: RTCPeerConnection;
  gain: GainNode;
  source: MediaStreamAudioSourceNode | null;
  speaking: boolean;
  level: number;
}

export class VoiceManager {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outputGain: GainNode | null = null;
  private micStream: MediaStream | null = null;
  private micTrack: MediaStreamTrack | null = null;
  private localGain: GainNode | null = null;
  private peers = new Map<string, VoicePeer>();
  private onSpeakingChange: ((userId: string, speaking: boolean) => void) | null = null;
  private onMuteChange: ((muted: boolean) => void) | null = null;
  private micLevel = 0;
  private micInterval: number | null = null;
  private muted = false;
  private enabled = true;
  private ready = false;
  private localUserId = "";

  async ensureAudio() {
    if (this.audioCtx) return this.audioCtx;
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    this.audioCtx = new Ctx();
    if (this.audioCtx.state === "suspended") await this.audioCtx.resume();
    // Master volume (all output)
    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.value = 1;
    this.masterGain.connect(this.audioCtx.destination);
    // Incoming voice volume (applied to all peer gains)
    this.outputGain = this.audioCtx.createGain();
    this.outputGain.gain.value = 1;
    this.outputGain.connect(this.masterGain);
    // Local mic monitoring
    this.localGain = this.audioCtx.createGain();
    this.localGain.gain.value = this.enabled && !this.muted ? 1 : 0;
    this.localGain.connect(this.audioCtx.destination);
    this.ready = true;
    return this.audioCtx;
  }

  async requestMic() {
    await this.ensureAudio();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.micStream = stream;
    this.micTrack = stream.getAudioTracks()[0] ?? null;
    if (this.micTrack) this.micTrack.enabled = !this.muted;
    if (this.localGain && this.micStream) {
      const src = this.audioCtx!.createMediaStreamSource(this.micStream);
      src.connect(this.localGain);
    }
    this.startMicMeter();
    return stream;
  }

  isMicActive() { return this.micTrack ? this.micTrack.enabled : false; }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.micTrack) this.micTrack.enabled = !muted;
    if (this.localGain) this.localGain.gain.value = (this.enabled && !muted) ? 1 : 0;
    this.onMuteChange?.(muted);
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (this.localGain) this.localGain.gain.value = (enabled && !this.muted) ? 1 : 0;
  }

  setMasterVolume(v: number) { if (this.masterGain) this.masterGain.gain.value = v; }
  setIncomingVolume(v: number) { if (this.outputGain) this.outputGain.gain.value = v; }

  private createPeer(userId: string): VoicePeer {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    const gain = this.audioCtx!.createGain();
    gain.gain.value = 0;
    gain.connect(this.outputGain!);
    const peer: VoicePeer = { userId, pc, gain, source: null, speaking: false, level: 0 };
    this.peers.set(userId, peer);
    return peer;
  }

  async addPeer(userId: string, signal: (payload: any) => void) {
    if (this.peers.has(userId)) return;
    const peer = this.createPeer(userId);
    const { pc } = peer;

    pc.onicecandidate = (e) => { if (e.candidate) signal({ ice: e.candidate }); };
    pc.ontrack = (e) => {
      const src = this.audioCtx!.createMediaStreamSource(e.streams[0]);
      peer.source = src;
      src.connect(peer.gain);
      peer.speaking = true;
      this.onSpeakingChange?.(userId, true);
      const [track] = e.streams[0].getAudioTracks();
      if (track) {
        track.onmute = () => { peer.speaking = false; this.onSpeakingChange?.(userId, false); };
        track.onunmute = () => { peer.speaking = true; this.onSpeakingChange?.(userId, true); };
      }
    };

    if (this.micStream && this.micTrack) pc.addTrack(this.micTrack, this.micStream);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    signal({ offer });
  }

  async handleSignal(userId: string, payload: any, signalBack: (payload: any) => void) {
    let peer = this.peers.get(userId);
    if (!peer) peer = this.createPeer(userId);
    const { pc } = peer;
    if (payload.offer) {
      await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      signalBack({ answer });
    } else if (payload.answer) {
      await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
    } else if (payload.ice) {
      await pc.addIceCandidate(new RTCIceCandidate(payload.ice));
    }
  }

  removePeer(userId: string) {
    const p = this.peers.get(userId);
    if (p) {
      p.pc.close();
      p.source?.disconnect();
      p.gain.disconnect();
      this.peers.delete(userId);
      this.onSpeakingChange?.(userId, false);
    }
  }

  updateDistance(userId: string, distance: number) {
    const p = this.peers.get(userId);
    if (!p || !this.audioCtx) return;
    const maxD = VOICE_MAX_DISTANCE;
    let vol = 1 - distance / maxD;
    if (vol < 0) vol = 0;
    if (vol > 1) vol = 1;
    p.gain.gain.setTargetAtTime(vol, this.audioCtx.currentTime, 0.06);
    p.level = vol;
  }

  updateAllDistances(positions: Map<string, { x: number; z: number }>, myX: number, myZ: number) {
    for (const [userId, pos] of positions) {
      if (userId === this.localUserId) continue;
      const dx = pos.x - myX, dz = pos.z - myZ;
      this.updateDistance(userId, Math.sqrt(dx * dx + dz * dz));
    }
  }

  setLocalUserId(id: string) { this.localUserId = id; }

  private startMicMeter() {
    if (!this.audioCtx || !this.micStream) return;
    const analyser = this.audioCtx.createAnalyser();
    analyser.fftSize = 256;
    const src = this.audioCtx.createMediaStreamSource(this.micStream);
    src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      this.micLevel = sum / data.length / 255;
      this.micInterval = requestAnimationFrame(tick);
    };
    this.micInterval = requestAnimationFrame(tick);
  }

  getMicLevel() { return this.micLevel; }
  destroy() {
    if (this.micInterval) cancelAnimationFrame(this.micInterval);
    this.peers.forEach((p) => { p.pc.close(); p.gain.disconnect(); });
    this.peers.clear();
    this.micTrack?.stop();
    this.audioCtx?.close();
  }

  onSpeaking(cb: (userId: string, speaking: boolean) => void) { this.onSpeakingChange = cb; }
  onMute(cb: (muted: boolean) => void) { this.onMuteChange = cb; }
}

export const voice = new VoiceManager();
