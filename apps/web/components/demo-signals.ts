// Signaling for the local two-tab classroom only. Media still travels via WebRTC.
export function demoSignals(room:string,side:string,key:string) {
  const bus=new BroadcastChannel("maharat-classroom-"+room);
  let peer:string|null=null, sdp:string|undefined, seen=0;
  const hello=()=>bus.postMessage({side,key});
  bus.onmessage=({data})=>{
    if(data.side===side || (data.to && data.to!==key)) return;
    if(data.left){
      if(peer===data.key) {peer=null;sdp=undefined;}
      return;
    }
    if(peer!==data.key){
      peer=data.key;
      sdp=undefined;
      hello();
    }
    seen=Date.now();
    if(data.sdp) sdp=data.sdp;
  };
  hello();
  return {
    poll(){
      hello();
      if(Date.now()-seen>30000){peer=null;sdp=undefined;}
      return {peer,sdp};
    },
    send(to:string,description:string){bus.postMessage({side,key,to,sdp:description});},
    close(){bus.postMessage({side,key,left:true});bus.close();}
  };
}
