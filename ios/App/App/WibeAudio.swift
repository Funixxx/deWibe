import UIKit
import Capacitor
import AVFoundation
import MediaPlayer
import CryptoKit

class PlayerController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WibeAudio())
    }
}

private struct Song {
    let id: String
    let title: String
    let artist: String
    let url: URL
    let radio: Bool

    init?(_ row: JSObject) {
        guard let key = row["id"] as? String else { return nil }
        id = key
        title = row["title"] as? String ?? "deWibe"
        artist = row["artist"] as? String ?? ""
        radio = row["radio"] as? Bool ?? false
        if radio {
            url = Bundle.main.url(forResource: "wibe", withExtension: "mp3", subdirectory: "public")
                ?? WibeServer.site.appendingPathComponent("wibe.mp3")
        } else if let file = row["path"] as? String,
                  file.range(of: #"^[a-f0-9]{64}\.[a-zA-Z0-9]{1,6}$"#, options: .regularExpression) != nil {
            url = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
                .appendingPathComponent("dewibe-audio").appendingPathComponent(file)
        } else if let link = row["remote"] as? String,
                  link.range(of: #"^https://api\.audius\.co/v1/tracks/[a-zA-Z0-9_-]{1,60}/stream\?app_name=deWibe$"#, options: .regularExpression) != nil,
                  let remote = URL(string: link) {
            url = remote
        } else { return nil }
    }
}

@objc(WibeAudio)
public class WibeAudio: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WibeAudio"
    public let jsName = "WibeAudio"
    public let pluginMethods: [CAPPluginMethod] = ["cacheKey","exportProfile","queue","command","configure","artwork","request","login"].map {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }
    private let server = WibeServer()
    private var songs = [Song]()
    private var current: Song?
    private var mode = 0, token = 0, generation = 0
    private var ownsSession = false
    private var active = false, interrupted = false, counted = true
    private var timer: Timer?
    private var picture: MPMediaItemArtwork?
    private var commands = [(MPRemoteCommand,Any)]()
    private var player: AVPlayer?
    private var endObserver: NSObjectProtocol?
    private var observation: NSKeyValueObservation?
    private let engine = AVAudioEngine()
    private let node = AVAudioPlayerNode()
    private let eq = AVAudioUnitEQ(numberOfBands: 4)
    private let echo = AVAudioUnitDelay()
    private let hall = AVAudioUnitReverb()
    private let tape = AVAudioUnitDistortion()
    private var file: AVAudioFile?
    private var offset = 0.0
    private var duration: Double {
        if let f = file { return Double(f.length) / f.processingFormat.sampleRate }
        let d = player?.currentItem?.duration.seconds ?? 0
        return d.isFinite ? d : 0
    }
    private var time: Double {
        if let p = player {
            let seconds = p.currentTime().seconds
            return seconds.isFinite ? seconds : 0
        }
        guard let render = node.lastRenderTime, let when = node.playerTime(forNodeTime: render) else { return offset }
        return max(0,offset + Double(when.sampleTime) / when.sampleRate)
    }

    public override func load() {
        DispatchQueue.main.async { [weak self] in self?.setup() }
    }

    private func setup() {
        for unit in [node as AVAudioNode,eq,echo,hall,tape] { engine.attach(unit) }
        hall.loadFactoryPreset(.largeHall)
        tape.loadFactoryPreset(.multiBrokenSpeaker)
        tape.preGain = -8
        tape.wetDryMix = 0
        echo.delayTime = 0.21
        echo.feedback = 38
        echo.wetDryMix = 0
        hall.wetDryMix = 0
        let center = MPRemoteCommandCenter.shared()
        bind(center.playCommand,"play")
        bind(center.pauseCommand,"pause")
        bind(center.togglePlayPauseCommand,"toggle")
        bind(center.nextTrackCommand,"next")
        bind(center.previousTrackCommand,"previous")
        bind(center.changePlaybackPositionCommand,"seek")
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(interruption(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        nc.addObserver(self, selector: #selector(route(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
        nc.addObserver(self, selector: #selector(refresh), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    private func bind(_ command: MPRemoteCommand, _ action: String) {
        command.isEnabled = true
        let target = command.addTarget { [weak self] event in
            let pos = (event as? MPChangePlaybackPositionCommandEvent)?.positionTime ?? 0
            DispatchQueue.main.async { self?.performAction(action,pos) }
            return .success
        }
        commands.append((command,target))
    }
    deinit {
        timer?.invalidate()
        if let observer = endObserver { NotificationCenter.default.removeObserver(observer) }
        for (command,target) in commands { command.removeTarget(target) }
        NotificationCenter.default.removeObserver(self)
    }

    @objc private func interruption(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt else { return }
        let flags = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
        DispatchQueue.main.async {
            if raw == AVAudioSession.InterruptionType.began.rawValue {
                self.interrupted = self.active
                self.pause(release: false)
            } else {
                if self.interrupted && AVAudioSession.InterruptionOptions(rawValue: flags).contains(.shouldResume) { self.play() }
                self.interrupted = false
            }
        }
    }
    @objc private func route(_ note: Notification) {
        if let reason = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
           reason == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue {
            DispatchQueue.main.async { self.interrupted = false; self.pause() }
        }
    }
    @objc private func refresh() { emit() }

    @objc func cacheKey(_ call: CAPPluginCall) {
        let data = Data(call.getString("id","").utf8)
        let key = SHA256.hash(data:data).map { String(format:"%02x",$0) }.joined()
        call.resolve(["key":key])
    }

    @objc func exportProfile(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController, let text = call.getString("json") else {
                call.reject("Missing profile")
                return
            }
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            let file = folder.appendingPathComponent("deWibe.json")
            do {
                try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
                try Data(text.utf8).write(to:file,options:[.atomic,.completeFileProtection])
                let sheet = UIActivityViewController(activityItems:[file],applicationActivities:nil)
                sheet.popoverPresentationController?.sourceView = parent.view
                sheet.popoverPresentationController?.sourceRect = CGRect(x:parent.view.bounds.midX,y:parent.view.bounds.midY,width:1,height:1)
                sheet.completionWithItemsHandler = { _,_,_,_ in
                    try? FileManager.default.removeItem(at:folder)
                    call.resolve()
                }
                parent.present(sheet,animated:true)
            } catch { call.reject("Export failed") }
        }
    }

    @objc func request(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.server.request(call) }
    }
    @objc func login(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.server.login(call, from: self.bridge?.viewController) }
    }
    @objc func artwork(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.current?.id == call.getString("id"), let data = Data(base64Encoded:call.getString("base64","")),
               let image = UIImage(data:data) {
                self.picture = MPMediaItemArtwork(boundsSize:image.size) { _ in image }
                self.publish()
            }
            call.resolve()
        }
    }
    @objc func configure(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let scene = call.getString("scene","clean")
            let gains = call.getArray("levels",NSNumber.self) ?? []
            let types: [AVAudioUnitEQFilterType] = [.lowShelf,.parametric,.highShelf,.lowPass]
            let frequencies: [Float] = [210,1000,4100,scene == "wall" ? 350 : 5400]
            for (i,b) in self.eq.bands.enumerated() {
                b.filterType = types[i]
                b.frequency = frequencies[i]
                b.bandwidth = 1.5
                b.gain = i < 3 && i < gains.count ? min(12,max(-12,gains[i].floatValue)) : 0
                b.bypass = i == 3 && scene != "wall" && scene != "tape"
            }
            self.eq.globalGain = scene == "wall" ? -7 : -2
            self.hall.wetDryMix = scene == "hall" ? 40 : 0
            self.echo.wetDryMix = scene == "hall" ? 30 : 0
            self.tape.wetDryMix = scene == "tape" ? 9 : 0
            call.resolve()
        }
    }

    @objc func queue(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let version = call.getInt("token",0)
            guard version >= self.token else { call.resolve(); return }
            let items = (call.getArray("items",JSObject.self) ?? []).compactMap(Song.init)
            let sameVersion = version == self.token
            self.token = version
            self.songs = items
            self.mode = call.getInt("repeatMode",0)
            // A cache update must never rewind a queue advanced by the lock screen.
            if sameVersion, self.current != nil { call.resolve(); return }
            guard let song = items.first(where: { $0.id == call.getString("id") }) else {
                self.stop()
                call.reject("Missing audio resource")
                return
            }
            if (self.file == nil && self.player == nil) || self.current?.id != song.id || self.current?.url != song.url {
                self.open(song, start:call.getBool("play",false))
            } else {
                self.current = song
                if call.getBool("play",false) && !self.active { self.play() }
                else { self.emit() }
            }
            call.resolve()
        }
    }
    @objc func command(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if call.getString("action") == "hold" {
                if self.current?.id != call.getString("id") { self.stop() }
                call.resolve()
                return
            }
            self.performAction(call.getString("action",""),call.getDouble("time",0))
            call.resolve()
        }
    }
    private func performAction(_ action:String,_ position:Double) {
        switch action {
        case "play": play()
        case "pause": interrupted = false; pause()
        case "toggle": if active { pause() } else { play() }
        case "stop": stop()
        case "next": advance(1)
        case "previous": advance(-1)
        case "seek": seek(position)
        default: emit()
        }
    }

    private func open(_ song:Song,start:Bool) {
        let savedPicture = current?.id == song.id ? picture : nil
        stop(release:false)
        picture = savedPicture
        current = song
        counted = true
        if song.url.isFileURL {
            do {
                let f = try AVAudioFile(forReading:song.url)
                guard f.length > 0, f.processingFormat.channelCount <= 2 else { fail(); return }
                file = f
                let chain: [AVAudioNode] = [node,eq,tape,echo,hall,engine.mainMixerNode]
                for i in 0..<(chain.count-1) {
                    engine.connect(chain[i],to:chain[i+1],format:f.processingFormat)
                }
                schedule(0)
            } catch { fail(); return }
        } else {
            let item = AVPlayerItem(url:song.url)
            player = AVPlayer(playerItem:item)
            endObserver = NotificationCenter.default.addObserver(forName:.AVPlayerItemDidPlayToEndTime,object:item,queue:.main) { [weak self] _ in
                if self?.player?.currentItem === item { self?.finished() }
            }
            observation = item.observe(\.status,options:[.initial,.new]) { [weak self] item,_ in
                DispatchQueue.main.async {
                    guard self?.player?.currentItem === item else { return }
                    if item.status == .failed { self?.fail() } else { self?.emit() }
                }
            }
        }
        if start { play() } else { emit(updateInfo:false) }
    }
    private func schedule(_ pos:Double) {
        guard let f = file else { return }
        generation += 1
        let version = generation
        node.stop()
        offset = pos
        let frame = min(f.length-1,AVAudioFramePosition(pos*f.processingFormat.sampleRate))
        node.scheduleSegment(f,startingFrame:frame,frameCount:AVAudioFrameCount(clamping:f.length-frame),at:nil,completionCallbackType:.dataPlayedBack) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, version == self.generation, self.active else { return }
                self.finished()
            }
        }
    }
    private func play() {
        guard let song = current else { return }
        if file == nil && (player == nil || player?.currentItem?.status == .failed) {
            open(song,start:true)
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback,mode:.default)
            try session.setActive(true)
            ownsSession = true
            if let p = player { p.play() }
            else {
                if !engine.isRunning { try engine.start() }
                node.play()
            }
            active = true
            timer?.invalidate()
            timer = Timer.scheduledTimer(withTimeInterval:0.45,repeats:true) { [weak self] _ in
                if UIApplication.shared.applicationState == .active { self?.emit(updateInfo:false) }
            }
            emit()
        } catch { fail() }
    }
    private func pause(release:Bool = true) {
        active = false
        timer?.invalidate()
        player?.pause()
        if file != nil { node.pause(); engine.pause() }
        if release { try? AVAudioSession.sharedInstance().setActive(false,options:.notifyOthersOnDeactivation) }
        emit()
    }
    private func stop(release:Bool = true) {
        generation += 1
        active = false
        timer?.invalidate()
        observation = nil
        if let observer = endObserver { NotificationCenter.default.removeObserver(observer); endObserver = nil }
        player?.pause()
        player = nil
        node.stop()
        engine.stop()
        file = nil
        current = nil
        picture = nil
        offset = 0
        if release {
            ownsSession = false
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            try? AVAudioSession.sharedInstance().setActive(false,options:.notifyOthersOnDeactivation)
        }
    }
    private func seek(_ value:Double) {
        guard value.isFinite,duration > 0 else { return }
        let pos = min(max(0,value),max(0,duration-0.01))
        if pos > time+0.25 { counted = false }
        if let p = player { p.seek(to:CMTime(seconds:pos,preferredTimescale:600)) }
        else { schedule(pos); if active { node.play() } }
        emit()
    }
    private func advance(_ step:Int) {
        guard let i = songs.firstIndex(where:{ $0.id == current?.id }) else { return }
        open(songs[(i+step+songs.count)%songs.count],start:active)
    }
    private func finished() {
        if counted && file != nil && current?.radio == false { emit(completed:current?.id) }
        if let song = current, song.radio || mode == 2 { open(song,start:true) }
        else if current?.id == songs.last?.id && mode == 0 { pause(); seek(0); counted = true }
        else { advance(1) }
    }
    private func fail() {
        pause()
        emit(error:"Не удалось воспроизвести трек на iPhone")
    }
    private func publish() {
        guard ownsSession, let song = current else { return }
        var info:[String:Any] = [MPMediaItemPropertyTitle:song.title,MPMediaItemPropertyArtist:song.artist,
            MPNowPlayingInfoPropertyElapsedPlaybackTime:time,MPNowPlayingInfoPropertyPlaybackRate:active ? 1.0 : 0.0]
        if duration > 0 { info[MPMediaItemPropertyPlaybackDuration] = duration }
        if let art = picture { info[MPMediaItemPropertyArtwork] = art }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }
    private func emit(completed:String? = nil,error:String? = nil,updateInfo:Bool = true) {
        guard let song = current else { return }
        if updateInfo { publish() }
        var data:JSObject = ["id":song.id,"token":token,"playing":active,"time":time,"duration":duration]
        if let key = completed { data["completed"] = key }
        if let message = error { data["error"] = message }
        notifyListeners("state",data:data)
    }
}
