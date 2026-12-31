import { apiGet, apiMutate, ApiError, API_URL } from "../lib/api";

type Peer = { key:string; name:string; tutor:boolean; sdp?:string };
export type Mode = "camera" | "screen" | null;
export type Tile = Peer & {
  audio?:MediaStream; video?:MediaStream; mic:boolean; mode:Mode;
  state:"connecting"|"online"|"failed";
};
type Link = {
  pc:RTCPeerConnection; tile:Tile; channel?:RTCDataChannel;
  audio?:RTCRtpSender; video?:RTCRtpSender; negotiating?:boolean;
};

export class MeetingClient {
  private peers = new Map<string,Link>();
  private key = "";
  private stopped = false;
  private timer?: ReturnType<typeof setTimeout>;
  private failures=0;
  private path:string;
  private csrf="";
  private ice:RTCIceServer[]=[];
  private rejoins=0;
  mic?:MediaStreamTrack;
  camera?:MediaStreamTrack;
  mode:Mode=null;

  constructor(id:string, private render:(tiles:Tile[])=>void,
    private receive:(name:string,text:string)=>void, private status:(value:string)=>void) {
    this.path="/lessons/course/"+id+"/meeting";
  }

  private refresh() {
    if (!this.stopped) this.render([...this.peers.values()].map(l=>({...l.tile})));
  }

  async start() {
    try {
      await this.enter();
      if(this.stopped) return;
      this.csrf=(await apiGet<{csrfToken:string}>("/auth/csrf")).csrfToken;
      if (this.stopped) return;
      this.status("online");
      await this.poll();
    } catch(e) {
      if (!this.stopped) this.status(e instanceof ApiError && e.status===409 ? "full" : "error");
    }
  }

  /** Takes a seat under a new key. Microphone and camera stay on and are attached to the new connections. */
  private async enter() {
    const {key,iceServers}=await apiMutate<{key:string;iceServers:RTCIceServer[]}>(this.path,"POST");
    for(const link of this.peers.values()) link.pc.close();
    this.peers.clear();
    this.key=key;
    this.ice=iceServers;
    if(this.stopped) void this.leave();
  }

  private async poll() {
    if(this.stopped) return;
    try {
      const known=[...this.peers].filter(([,l])=>l.pc.remoteDescription).map(([k])=>k);
      const list=await apiGet<Peer[]>(this.path+"/"+this.key+"?received="+known.join(","));
      if(this.stopped) return;
      this.failures=0;
      if([...this.peers.values()].some(l=>l.tile.state==="online")) this.rejoins=0;
      const previousCount=this.peers.size;
      for (const [key,link] of this.peers) if(!list.some(p=>p.key===key)) {
        this.peers.delete(key);
        link.pc.close();
      }
      for(const peer of list) {
        let link=this.peers.get(peer.key);
        if(!link) {
          link=this.connect(peer);
          this.peers.set(peer.key,link);
          // A stable ordering ensures exactly one offer per pair.
          if(this.key<peer.key) void this.negotiate(link);
        }
        if(peer.sdp && !link.pc.remoteDescription && !link.negotiating) void this.negotiate(link,peer.sdp);
      }
      if(previousCount!==this.peers.size && this.camera) for(const link of this.peers.values()) void this.limitVideo(link);
      this.refresh();
    } catch(e) {
      if(this.stopped) return;
      const code=e instanceof ApiError?e.status:0;
      // Direct connections survive a server or network hiccup, so allow about two minutes before giving up.
      if([401,403,404].includes(code) || ++this.failures>=50) {
        this.stop(); this.status("error"); return;
      }
      // The seat expired during an outage: take it again instead of ending the lesson.
      if(code===410) {
        if(++this.rejoins>10) { this.stop(); this.status("error"); return; }
        try { await this.enter(); }
        catch(error) {
          if(error instanceof ApiError && [401,403,404,409].includes(error.status)) {
            this.stop(); this.status(error.status===409?"full":"error"); return;
          }
        }
      }
    }
    if(!this.stopped) this.timer=setTimeout(()=>void this.poll(),2200);
  }

  private connect({key,name,tutor}:Peer): Link {
    const pc=new RTCPeerConnection({iceServers:this.ice});
    const link:Link={pc,tile:{key,name,tutor,state:"connecting",mic:false,mode:null}};
    pc.ontrack=({track})=>{
      if(track.kind==="audio") link.tile.audio=new MediaStream([track]);
      else link.tile.video=new MediaStream([track]);
      this.refresh();
    };
    const attach=(channel:RTCDataChannel)=>{
      link.channel=channel;
      const open=()=>{link.tile.state="online";this.announce(link);this.refresh();};
      channel.onopen=open;
      if(channel.readyState==="open") open();
      channel.onclose=()=>{link.tile.state="failed";this.refresh();};
      channel.onmessage=event=>{
        if(this.peers.get(key)!==link || typeof event.data!=="string" || event.data.length>10000) return;
        try {
          const data=JSON.parse(event.data);
          if(data.type==="chat" && typeof data.text==="string" && data.text.length<=1500) this.receive(name,data.text);
          if(data.type==="state"){
            link.tile.mic=data.mic===true;
            link.tile.mode=data.mode==="screen"||data.mode==="camera"?data.mode:null;
            this.refresh();
          }
        } catch { /* Discard invalid peer messages. */ }
      };
    };
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==="failed"){link.tile.state="failed";this.refresh();}
    };
    if(this.key<key){
      link.audio=pc.addTransceiver("audio",{direction:"sendrecv"}).sender;
      link.video=pc.addTransceiver("video",{direction:"sendrecv"}).sender;
      attach(pc.createDataChannel("meeting"));
    } else pc.ondatachannel=e=>attach(e.channel);
    return link;
  }

  private async negotiate(link:Link,sdp?:string) {
    const {pc,tile}=link;
    link.negotiating=true;
    try {
      const first=this.key<tile.key;
      if(sdp) await pc.setRemoteDescription({type:first?"answer":"offer",sdp});
      if(!first) for(const t of pc.getTransceivers()){
        t.direction="sendrecv";
        if(t.receiver.track.kind==="audio") link.audio=t.sender;
        else link.video=t.sender;
      }
      if(first && sdp) {await this.apply(link); return;}
      await pc.setLocalDescription(first?await pc.createOffer():await pc.createAnswer());
      if(pc.iceGatheringState!=="complete") await new Promise<void>(resolve=>{
        const timeout=setTimeout(resolve,3500);
        pc.onicegatheringstatechange=()=>{
          if(pc.iceGatheringState==="complete"){clearTimeout(timeout);resolve();}
        };
      });
      if(this.stopped || this.peers.get(tile.key)!==link) return;
      const payload={to:tile.key,sdp:pc.localDescription?.sdp};
      const endpoint=this.path+"/"+this.key;
      const result=await fetch(API_URL+endpoint,{credentials:"include",method:"POST",
        headers:{"content-type":"application/json","x-csrf-token":this.csrf},body:JSON.stringify(payload)});
      if(result.status===403) await apiMutate(endpoint,"POST",payload);
      else if(!result.ok) throw Error("Peer unavailable");
      await this.apply(link);
    } catch {
      if(this.peers.get(tile.key)===link){tile.state="failed";this.refresh();}
    } finally {link.negotiating=false;}
  }

  private announce(link:Link) {
    if(link.channel?.readyState==="open")
      link.channel.send(JSON.stringify({type:"state",mic:!!this.mic,mode:this.mode}));
  }

  private async apply(link:Link) {
    if(link.audio && link.audio.track!==(this.mic??null)) await link.audio.replaceTrack(this.mic??null);
    if(link.video && link.video.track!==(this.camera??null)) await link.video.replaceTrack(this.camera??null);
    await this.limitVideo(link);
    this.announce(link);
  }

  private async limitVideo(link:Link){
    const sender=link.video;
    if(!sender?.track || link.pc.signalingState!=="stable") return;
    try {
      const params=sender.getParameters();
      if(!params.encodings.length) return;
      const target=this.mode==="screen"?6000000:3200000;
      params.encodings[0].maxBitrate=Math.min(1000000,Math.floor(target/Math.max(1,this.peers.size)));
      await sender.setParameters(params);
    } catch { /* Some browsers only support capture constraints. */ }
  }

  async share(kind:"audio"|"camera"|"screen",track?:MediaStreamTrack) {
    if(this.stopped){track?.stop();return;}
    const old=kind==="audio"?this.mic:this.camera;
    if(kind==="audio") this.mic=track;
    else { this.camera=track;this.mode=track?kind:null; }
    old?.stop();
    const results=await Promise.allSettled([...this.peers.values()].map(link=>this.apply(link)));
    if(results.some(r=>r.status==="rejected")) throw Error("Media failed");
  }

  send(text:string) {
    for(const link of this.peers.values()) if(link.channel?.readyState==="open")
      link.channel.send(JSON.stringify({type:"chat",text}));
  }

  private async leave(){
    if(!this.key)return;
    try {await apiMutate(this.path+"/"+this.key,"DELETE");} catch { /* Timeout also clears the seat. */ }
  }
  stop(){
    if(this.stopped)return;
    this.stopped=true;
    clearTimeout(this.timer);
    this.mic?.stop(); this.camera?.stop();
    for(const l of this.peers.values()) l.pc.close();
    this.peers.clear();
    void this.leave();
  }
}
