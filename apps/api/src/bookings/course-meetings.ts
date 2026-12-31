import { ConflictException, ForbiddenException, GoneException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { IsString, IsUUID, MaxLength, MinLength } from "class-validator";
import type { AuthenticatedUser } from "../auth/auth.types";

export const MEETING_LIMIT = 30;
export class MeetingSignal {
  @IsUUID() to!: string;
  @IsString() @MinLength(1) @MaxLength(48000) sdp!: string;
}
type Member = {
  key: string; name: string; tutor: boolean; seen: number;
  offers: Map<string, {sdp:string; until:number}>;
};
type Room = Map<string, Member>;

// Each user has one seat. Rejoining rotates their public peer key and invalidates stale messages.
export class CourseMeetings {
  private rooms = new Map<string, Room>();
  private sweep?: NodeJS.Timeout;

  private remove(room: Room, id:string) {
    const member = room.get(id);
    if (!member) return;
    room.delete(id);
    for (const other of room.values()) other.offers.delete(member.key);
  }

  private cleanup() {
    for (const [id,room] of this.rooms) {
      for (const [uid,peer] of room) {
        if (Date.now()-peer.seen > 35000) this.remove(room,uid);
        else for (const [key,offer] of peer.offers) if (offer.until < Date.now()) peer.offers.delete(key);
      }
      if (!room.size) this.rooms.delete(id);
    }
    if (!this.rooms.size) { clearInterval(this.sweep); this.sweep=undefined; }
  }

  join(id:string, user:AuthenticatedUser, tutor:boolean) {
    this.cleanup();
    const room=this.rooms.get(id) ?? new Map<string,Member>();
    this.remove(room,user.id);
    if (!tutor && [...room.values()].filter(m=>!m.tutor).length >= MEETING_LIMIT-1)
      throw new ConflictException("Meeting full");
    const key=randomUUID();
    room.set(user.id,{key,name:user.displayName,tutor,seen:Date.now(),offers:new Map()});
    this.rooms.set(id,room);
    this.sweep ??= setInterval(()=>this.cleanup(),10000).unref();
    return {key};
  }

  private current(id:string,uid:string,key:string) {
    const room=this.rooms.get(id);
    const me=room?.get(uid);
    // Replaced by a newer tab or device: that one keeps the seat.
    if (me && me.key!==key) throw new ForbiddenException("Joined elsewhere");
    // Dropped after a long outage or a server restart: the client may take its seat again.
    if (!room || !me || Date.now()-me.seen>35000) throw new GoneException("Rejoin meeting");
    me.seen=Date.now();
    return {room,me};
  }

  poll(id:string,uid:string,key:string,received = "") {
    const {room,me}=this.current(id,uid,key);
    const known = new Set(received.split(","));
    return [...room.values()].filter(p=>p!==me && Date.now()-p.seen<=35000).map(p=>{
      const offer=me.offers.get(p.key);
      return {key:p.key,name:p.name,tutor:p.tutor,sdp:!known.has(p.key) && offer && offer.until>Date.now()?offer.sdp:undefined};
    });
  }

  signal(id:string,uid:string,key:string,data:MeetingSignal) {
    const {room,me}=this.current(id,uid,key);
    const target=[...room.values()].find(p=>p.key===data.to && p!==me);
    if (!target) throw new ConflictException("Peer left");
    target.offers.set(key,{sdp:data.sdp,until:Date.now()+30000});
    return {ok:true};
  }

  leave(id:string,uid:string,key:string) {
    const room=this.rooms.get(id);
    if (room?.get(uid)?.key===key) this.remove(room,uid);
    return {ok:true};
  }
}
