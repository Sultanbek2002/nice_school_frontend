"use client";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import Cookies from "js-cookie";
import {routing} from "@/i18n/routing";
import {GO_API_URL} from "@/utils/apiData";
import SupportConversation from "./SupportConversation";
export default function SupportWidget(){
 const path=usePathname()?.replace(/\/+$/, "") || "/";
 const isHome=path==="/" || routing.locales.some(locale=>path==="/"+locale);
 return isHome?<HomeSupportWidget/>:null;
}
function HomeSupportWidget(){
 const [token,setToken]=useState(""),[open,setOpen]=useState(false),[unread,setUnread]=useState(0);
 useEffect(()=>{
  setOpen(new URLSearchParams(location.search).get("chat")==="open");
  const tick=()=>setToken(Cookies.get("auth_token")||"");tick();const timer=setInterval(tick,1500);
  return()=>clearInterval(timer);
 },[]);
 useEffect(()=>{
  setUnread(0);if(!token)return;
  let cancelled=false;
  const poll=async()=>{if(document.hidden)return;try{const r=await fetch(GO_API_URL+"/api/support/chat?after=4294967295",{headers:{Authorization:"Bearer "+token}});if(r.ok){const d=await r.json();if(!cancelled)setUnread(d.unread)}}catch{}};
  poll();const timer=setInterval(poll,6000);return()=>{cancelled=true;clearInterval(timer)};
 },[token]);
 return <div className="fixed bottom-5 right-4 z-[60]">
 {open&&<section role="dialog" aria-label="Чат с директором" className="mb-3 flex h-[min(560px,75dvh)] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl">
  <div className="flex items-center justify-between bg-[#0c2440] p-4 text-white"><div><h2 className="text-base font-bold !text-white">Вопрос директору</h2><p className="text-xs text-white/70">Ответ также придёт на вашу почту</p></div><button aria-label="Закрыть чат" onClick={()=>setOpen(false)} className="p-2 text-xl">×</button></div>
  {token?<SupportConversation key={token}/>:<p className="p-6 text-sm text-gray-700">Чтобы написать директору и видеть ответы, войдите в аккаунт через кнопку профиля вверху сайта. После входа откройте чат снова.</p>}
 </section>}
 <button onClick={()=>setOpen(!open)} aria-label="Открыть чат с директором" aria-expanded={open} className="ml-auto flex items-center gap-2 rounded-full bg-[#0c2440] px-5 py-4 text-sm text-white shadow-xl">Чат с директором {unread>0&&<span className="rounded-full bg-red-500 px-2">{unread}</span>}</button>
 </div>
}
