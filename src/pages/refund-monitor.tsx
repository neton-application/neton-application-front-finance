"use client";
import * as React from "react";
import { apiFetch, apiWrite } from "@neton/application-front-runtime/client";
import { useQuery, useQueryClient } from "@neton/application-front-runtime/client-context";
import { useDescribeError } from "@neton/application-front-runtime/errors";
import { useT } from "@neton/application-front-runtime/i18n";
import { Button, Drawer, DataTable, type DataColumn } from "@neton/application-front-kit";
import { formatMoney } from "@neton/application-front-runtime/types";

type Order = {id:number; number:string};
type Alert = Order & {category:string; due:number; paid:number; since:number; actor:number|null; total:number};
type Entry = {id:number; time:number; outcome:string; actor:number|null; note:string|null;
  ledger:number|null; credit:number|null; amount:number|null; due:number|null; paid:number|null};

export function RefundMonitor({selected,select}:{selected:Order|null;select:(v:Order|null)=>void}){
 const t=useT("finance");
 const client=useQueryClient();
 const describe=useDescribeError("finance");
 const [page,move]=React.useState(1);
 const [line,step]=React.useState(1);
 const [busy,setBusy]=React.useState(false);
 const [expanded,expand]=React.useState(true);
 const alerts=useQuery({queryKey:["refund-alerts",page],refetchInterval:30000,
   queryFn:()=>apiFetch<Alert[]>("/admin/pay/refund/alerts?page="+page)});
 const history=useQuery({queryKey:["refund-history",selected?.id,line],enabled:!!selected,
   queryFn:()=>apiFetch<Entry[]>("/admin/pay/refund/history?id="+selected?.id+"&page="+line)});
 React.useEffect(()=>step(1),[selected?.id]);
 React.useEffect(()=>{if(page>1&&alerts.data?.length===0)move(1)},[alerts.data,page]);
 const count=alerts.data?.[0]?.total??0;
 const latest=history.data?.[0];
 async function act(r:Alert,op:"ack"|"retry"){
   const note=window.prompt(t("refund.evidence",{number:r.number}))?.trim();
   if(!note)return;
   if(note.length<8||note.length>500){window.alert(t("refund.invalid"));return;}
   const outstanding=r.due-r.paid;
   if(op==="retry"&&!window.confirm(t("monitor.confirm",{number:r.number,amount:formatMoney(outstanding)})))return;
   setBusy(true);
   try {
     const left=await apiWrite<number>("/admin/pay/refund/"+op+"/"+r.id,"POST",{note,outstanding,category:r.category});
     if(op==="retry")window.alert(t("monitor.left")+" "+formatMoney(left));
   } catch(e){window.alert(describe(e));}
   finally{setBusy(false);void client.invalidateQueries();}
 }
 const cols:DataColumn<Alert>[]=[
   {key:"category",header:t("monitor.category"),cell:r=><strong className={r.actor?"":"text-amber-700"}>{t("monitor."+r.category)}</strong>},
   {key:"number",header:t("refund.field.merchantRefundId"),cell:r=><Button variant="outline" onClick={()=>select(r)}>{r.number}</Button>},
   {key:"since",header:t("monitor.since"),cell:r=>new Date(r.since).toLocaleString()},
   ...["due","paid","left"].map(key=>({key,header:t("monitor."+key),cell:(r:Alert)=>r.due?formatMoney(key==="due"?r.due:key==="paid"?r.paid:r.due-r.paid):"—"})),
   {key:"actions",header:t("monitor.follow"),cell:r=><div className="flex items-center gap-2">
    {r.actor?<span>{t("monitor.acked")} #{r.actor}</span>:<Button disabled={busy} variant="outline" onClick={()=>void act(r,"ack")}>{t("monitor.ack")}</Button>}
    {r.category==="DEBT"&&<Button disabled={busy} onClick={()=>void act(r,"retry")}>{t("monitor.retry")}</Button>}
   </div>}
 ];
 function pager(n:number,set:(v:number)=>void,more:boolean){
  return <div className="flex items-center justify-end gap-3 p-2">
    <Button variant="outline" disabled={n===1} onClick={()=>set(n-1)}>{t("bill.prev")}</Button>{n}
    <Button variant="outline" disabled={!more} onClick={()=>set(n+1)}>{t("bill.next")}</Button></div>;
 }
 return <section className="front-surface mb-5 overflow-hidden rounded-2xl">
  <div className="flex items-center justify-between gap-3 p-4">
   <div><strong role="status">{t("monitor.title")} · {count}</strong>
    <p className="text-sm text-[var(--muted-foreground)]">{t("monitor.hint")}</p></div>
   <Button variant="outline" onClick={()=>{void alerts.refetch();if(selected)void history.refetch()}}>{t("common.action.refresh")}</Button>
   {count>0&&<Button variant="outline" onClick={()=>expand(!expanded)}>{t(expanded?"monitor.hide":"monitor.show")}</Button>}
  </div>
  {alerts.error&&<p role="alert" className="p-3">{describe(alerts.error)}</p>}
  {expanded&&count>0&&<><DataTable columns={cols} rows={alerts.data??[]} rowKey={r=>r.id} loading={alerts.isPending} minWidth={1000}/>
   {count>20&&pager(page,move,count>page*20)}</>}
  <Drawer open={!!selected} onClose={()=>select(null)} title={t("monitor.history")+" · "+(selected?.number??"")}>
   {latest?.due!=null&&<div className="rounded-xl border p-3 font-medium">
    {t("monitor.due")} {formatMoney(latest.due)} · {t("monitor.paid")} {formatMoney(latest.paid??0)} · {t("monitor.left")} {formatMoney(latest.due-(latest.paid??0))}
   </div>}
   {history.error&&<p role="alert">{describe(history.error)}</p>}
   {history.data?.length===0&&<p>{t("monitor.empty")}</p>}
   {history.data?.map(e=><article key={e.id} className="border-b py-3 text-sm">
    <div className="flex justify-between gap-4"><strong>{t("monitor."+e.outcome)}</strong><time>{new Date(e.time).toLocaleString()}</time></div>
    <p>{e.actor?t("refund.actor")+" #"+e.actor:t("monitor.system")} {e.note}</p>
    {e.amount!=null&&<p>{formatMoney(e.amount)} · {t("monitor.ledger")} #{e.ledger} {e.credit?" · "+t("monitor.credit")+" #"+e.credit:""}</p>}
   </article>)}
   {pager(line,step,history.data?.length===20)}
  </Drawer>
 </section>
}
