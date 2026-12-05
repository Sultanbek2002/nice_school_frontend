"use client";
import {useEffect,useRef,useState} from "react";
import Cookies from "js-cookie";
import {GO_API_URL} from "@/utils/apiData";
type Message={id:number;body:string;staff:boolean;created_at:string};
export default function SupportConversation({staff=false,thread,onChange}:{staff?:boolean;thread?:number;onChange?:()=>void}){
 const [messages,setMessages]=useState<Message[]>([]),[body,setBody]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[status,setStatus]=useState("");
 const last=useRef(0),pending=useRef<{body:string;id:string}|null>(null),list=useRef<HTMLDivElement>(null);
 const base=staff?"/api/admin/questions/"+thread:"/api/support/chat";
 const headers=()=>({"Content-Type":"application/json",Authorization:"Bearer "+Cookies.get("auth_token")});
 useEffect(()=>{
  let cancelled=false,active=false;
  last.current=0;setMessages([]);setError("");setBody("");pending.current=null;
  const poll=async()=>{
   if(active||document.hidden)return;active=true;
   try{
    const res=await fetch(GO_API_URL+base+"?after="+last.current,{headers:headers()});
    const data=await res.json();if(!res.ok)throw Error(data.error||"Не удалось загрузить чат");
    if(cancelled)return;
    setStatus(data.thread?.status||"");
    if(data.messages.length){
     last.current=data.messages[data.messages.length-1].id;
     setMessages(prev=>[...prev,...data.messages.filter((m:Message)=>!prev.some(x=>x.id===m.id))].sort((a,b)=>a.id-b.id));
    }
    if(last.current)await fetch(GO_API_URL+(staff?base+"/read":"/api/support/read"),{method:"POST",headers:headers(),body:JSON.stringify({through:last.current})});
    if(!cancelled)setError("");
   }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Ошибка связи")}
   finally{active=false}
  };
  poll();const timer=setInterval(poll,4000);return()=>{cancelled=true;clearInterval(timer)};
 },[base,staff]);
 useEffect(()=>{if(list.current)list.current.scrollTop=list.current.scrollHeight},[messages.length]);
 const send=async(e:React.FormEvent)=>{
  e.preventDefault();if(busy||!body.trim())return;setBusy(true);setError("");
  const text=body.trim();if(pending.current?.body!==text)pending.current={body:text,id:crypto.randomUUID()};
  try{
   const res=await fetch(GO_API_URL+base,{method:"POST",headers:headers(),body:JSON.stringify({body:text,client_id:pending.current.id})});
   const data=await res.json();if(!res.ok)throw Error(data.error||"Не удалось отправить");
   setMessages(prev=>prev.some(x=>x.id===data.id)?prev:[...prev,data].sort((a,b)=>a.id-b.id));setBody("");pending.current=null;setStatus(staff?"answered":"waiting");onChange?.();
  }catch(e){setError(e instanceof Error?e.message:"Ошибка отправки")}
  finally{setBusy(false)}
 };
 return <div className="flex min-h-0 flex-1 flex-col">
  <p className="px-4 py-2 text-xs text-gray-500">{status==="waiting"?"Ожидает ответа":status==="answered"?"Отвечено":status==="closed"?"Закрыто. Новое сообщение откроет переписку снова.":"Напишите свой вопрос директору школы."}</p>
  <div ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
   {messages.map(m=><div key={m.id} className={"max-w-[90%] whitespace-pre-wrap break-words rounded-xl p-3 text-sm "+(m.staff===staff?"ml-auto bg-[#0c2440] text-white":"bg-gray-100 text-gray-900")}><p className="mb-1 text-xs opacity-70">{m.staff?"Директор":"Пользователь"}</p>{m.body}<time className="mt-2 block text-[10px] opacity-60">{new Date(m.created_at).toLocaleString()}</time></div>)}
  </div>
  {error&&<p role="alert" className="px-4 text-xs text-red-600">{error}</p>}
  <form onSubmit={send} className="flex gap-2 border-t p-3"><textarea aria-label="Сообщение" value={body} onChange={e=>setBody(e.target.value)} maxLength={4000} rows={2} placeholder="Ваше сообщение…" className="min-w-0 flex-1 resize-none rounded-lg border bg-white p-2 text-sm text-gray-900"/><button disabled={busy||!body.trim()} className="rounded-lg bg-[#0c2440] px-3 text-sm text-white disabled:opacity-40">{busy?"…":"Отправить"}</button></form>
 </div>
}
