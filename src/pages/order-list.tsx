"use client";
import * as React from "react"; import { ResourcePage } from "@neton/application-front-resource";
import { apiFetch, apiWrite } from "@neton/application-front-runtime/client";
import { usePermission, useQuery, useQueryClient } from "@neton/application-front-runtime/client-context";
import { useDescribeError } from "@neton/application-front-runtime/errors";
import { useT } from "@neton/application-front-runtime/i18n";

import { Button, DataTable, Drawer, Field, PageHeader, type DataColumn } from "@neton/application-front-kit";
import { formatMoney } from "@neton/application-front-runtime/types";

interface SyncResult { id: number; status: string; orderStatus: number; message?: string | null }

/**
 * 支付订单。待支付的订单可「同步支付状态」：向支付平台查单，平台确认已付且金额相符才置为已支付并入账。
 * 用来处理「用户付了钱但回调没到」；没有「手动标记已支付」—— 无平台凭证改状态等于凭空发钱。
 */
export default function Page(){
 const t=useT("finance");
 const describeError=useDescribeError("finance");
 const states=[0,1,2,3].map(value=>({value,label:t("order.status."+value)}));
 const canRefund=usePermission("pay:refund:create");
 async function refund(merchantOrderId:string,refundAmount:number){
  const reason=window.prompt(t("refund.reason"))?.trim();
  if(!reason || !window.confirm(t("refund.confirm",{order:merchantOrderId,amount:formatMoney(refundAmount)})))return;
  try{
   const result=await apiWrite<{status:number}|null>("/admin/pay/refund/create","POST",{
    merchantOrderId,refundAmount,reason,merchantRefundId:"RF"+crypto.randomUUID().replaceAll("-","")
   });
   window.alert(t(result?"refund.status."+result.status:"refund.unsupported"));
   void queryClient.invalidateQueries({queryKey:["pay-order"]});
   void queryClient.invalidateQueries({queryKey:["pay-refund"]});
  }catch(cause){window.alert(describeError(cause));}
 }
 const canSync=usePermission("pay:order:sync");
 const queryClient=useQueryClient();
 async function sync(id:number){
  try{
   const r=await apiWrite<SyncResult>(`/admin/pay/order/sync/${id}`,"POST",{});
   window.alert(t(`order.sync.result.${r.status}`,{message:r.message??""}));
   if(r.status==="PAID") void queryClient.invalidateQueries({queryKey:["pay-order"]});
  }catch(cause){ window.alert(t("order.sync.failed",{error:describeError(cause)})); }
 }
 const details=[{key:"id",label:t("order.field.id"),format:"mono" as const},{key:"merchantOrderId",label:t("order.field.merchantOrderId"),format:"mono" as const},{key:"subject",label:t("order.field.subject")},{key:"body",label:t("order.field.body")},{key:"price",label:t("common.field.amount"),format:"money" as const},{key:"channelCode",label:t("order.field.channel"),format:"mono" as const},{key:"channelOrderNo",label:t("order.field.channelOrderNo"),format:"mono" as const},{key:"status",label:t("common.field.status"),format:"status" as const,options:states},{key:"userIp",label:t("order.field.userIp"),format:"mono" as const},{key:"expireTime",label:t("order.field.expireTime"),format:"date" as const},{key:"successTime",label:t("order.field.successTime"),format:"date" as const},{key:"createdAt",label:t("common.field.createdAt"),format:"date" as const}];
 const [bills,setBills] = React.useState(false);
 if(bills) return <DailyBills back={()=>setBills(false)}/>;
 return <><div className="mb-3 flex justify-end"><Button variant="outline" onClick={()=>setBills(true)}>{t("bill.title")}</Button></div><ResourcePage config={{resourceKey:"pay-order",errorNamespace:"finance",eyebrow:t("order.eyebrow"),title:t("order.title"),description:t("order.description"),endpoint:"/pay/order",readOnly:true,permissions:{page:"pay:order:query"},detailFields:details,detailPath:(r)=>"get-detail/"+r.id,
  rowActions:(row)=>({primary:canSync&&Number(row.status)===0?[{label:t("order.sync.action"),onClick:()=>{void sync(Number(row.id));}}]:canRefund&&Number(row.status)===1?[{label:t("refund.create"),onClick:()=>{void refund(String(row.merchantOrderId),Number(row.price));}}]:[],more:[]}),
  fields:[{key:"id",label:t("order.field.id"),format:"mono"},{key:"merchantOrderId",label:t("order.field.merchantOrderId"),format:"mono"},{key:"subject",label:t("common.field.title")},{key:"price",label:t("common.field.amount"),format:"money"},{key:"channelCode",label:t("common.field.channel"),format:"mono"},{key:"status",label:t("common.field.status"),format:"status" as const,options:states},{key:"createdAt",label:t("common.field.createdAt"),format:"date"},{key:"merchantOrderId",label:t("order.field.merchantOrderId"),filter:true,table:false},{key:"channelCode",label:t("common.field.channelCode"),filter:true,table:false},{key:"status",label:t("common.field.status"),type:"select",options:states,filter:true,table:false}]}}/></>}

interface Summary {
  id:string; channel:string; day:string; amount:number; fee:number; expectedFee?:number;
  lines:number; open:number; differences:number;
}
interface Entry {
  entry:string; merchant:string; issue:string; price?:number; amount?:number; fee?:number; expectedFee?:number;
  decision:string; note?:string; actor?:string; evidence:string; revision:string;
}
const money = (n?:number) => n==null ? "—" : formatMoney(n);
function DailyBills({back}:{back:()=>void}) {
  const t=useT("finance");
  const describe=useDescribeError("finance");
  const allowed=usePermission("pay:order:query");
  const canReview=usePermission("pay:order:sync");
  const [page,move]=React.useState(1);
  const [linePage,moveLines]=React.useState(1);
  const [bill,select]=React.useState<Summary|null>(null);
  const [selected,edit]=React.useState<Entry|null>(null);
  const [note,write]=React.useState("");
  const [busy,pending]=React.useState(false);
  const [error,fail]=React.useState("");
  const list=useQuery({queryKey:["finance-bills",page],enabled:allowed,
    queryFn:()=>apiFetch<Summary[]>("/admin/pay/bill/list?page="+page)});
  const entries=useQuery({queryKey:["finance-bill-entries",bill?.id,linePage],enabled:allowed&&!!bill,
    queryFn:()=>apiFetch<Entry[]>("/admin/pay/bill/entries?id="+bill?.id+"&page="+linePage)});
  async function save(){
    if(!bill||!selected||busy||!note.trim())return;
    pending(true);
    try{
      const {entry,evidence,revision,decision}=selected;
      await apiWrite<void>("/admin/pay/bill/review","POST",{id:bill.id,entry,evidence,revision,
        decision:decision==="OPEN"?"REVIEWED":"OPEN",note:note.trim()});
      edit(null);
      await Promise.all([entries.refetch(),list.refetch()]);
    }catch(err){fail(describe(err))}finally{pending(false)}
  }
  const columns:DataColumn<Summary>[]=[
    {key:"day",header:t("bill.day"),cell:r=>r.day},
    {key:"channel",header:t("common.field.channel"),cell:r=>r.channel},
    {key:"lines",header:t("bill.lines"),cell:r=>r.lines},
    {key:"amount",header:t("bill.amount"),cell:r=>money(r.amount)},
    {key:"expected",header:t("bill.expected"),cell:r=>money(r.expectedFee)},
    {key:"fee",header:t("bill.fee"),cell:r=>money(r.fee)},
    {key:"differences",header:t("bill.difference"),cell:r=>r.differences},
    {key:"open",header:t("bill.open"),cell:r=><strong>{r.open}</strong>},
    {key:"view",header:"",cell:r=><Button variant="outline" onClick={()=>{select(r);moveLines(1)}}>{t("common.action.detail")}</Button>}
  ];
  const detail:DataColumn<Entry>[]=[
    {key:"merchant",header:t("order.field.merchantOrderId"),cell:r=>r.merchant},
    {key:"price",header:t("bill.price"),cell:r=>money(r.price)},
    {key:"amount",header:t("bill.amount"),cell:r=>money(r.amount)},
    {key:"expected",header:t("bill.expected"),cell:r=>money(r.expectedFee)},
    {key:"fee",header:t("bill.fee"),cell:r=>money(r.fee)},
    {key:"issue",header:t("bill.result"),cell:r=>t("bill."+r.issue)},
    {key:"decision",header:"",cell:r=>r.issue!=="MATCH"&&<Button variant="outline" onClick={()=>{edit(r);write("");fail("")}}>
      {t(r.decision==="OPEN"?"bill.open":"bill.reviewed")}</Button>}
  ];
  const pager=(n:number,change:(v:number)=>void,more:boolean)=><div className="flex items-center justify-end gap-3 p-3">
    <Button variant="outline" disabled={n===1} onClick={()=>change(n-1)}>{t("bill.prev")}</Button>{n}
    <Button variant="outline" disabled={!more} onClick={()=>change(n+1)}>{t("bill.next")}</Button></div>;
  if(!allowed)return <p>{t("records.forbidden")}</p>;
  return <div className="space-y-4">
    <PageHeader eyebrow={t("order.eyebrow")} title={bill?bill.channel+" · "+bill.day:t("bill.title")} description={t("bill.hint")}
      actions={<div className="flex gap-2"><Button variant="outline" onClick={()=>bill?select(null):back()}>{t(bill?"bill.title":"bill.back")}</Button>
        <Button onClick={()=>bill?entries.refetch():list.refetch()}>{t("common.action.refresh")}</Button></div>}/>
    <section className="front-surface overflow-hidden rounded-2xl">
    {bill?<><DataTable columns={detail} rows={entries.data??[]} rowKey={r=>r.entry} loading={entries.isPending}
       error={entries.error?describe(entries.error):null} minWidth={950}/>{pager(linePage,moveLines,entries.data?.length===25)}</>:
      <><DataTable columns={columns} rows={list.data??[]} rowKey={r=>r.id} loading={list.isPending}
       error={list.error?describe(list.error):null} minWidth={960}/>{pager(page,move,list.data?.length===20)}</>}
    </section>
    <Drawer open={!!selected} onClose={()=>{if(!busy)edit(null)}} title={selected?.merchant??""}>
      {selected&&<div className="space-y-4">
        <strong>{t("bill."+selected.issue)}</strong>
        <p>{t("bill.expected")} {money(selected.expectedFee)} · {t("bill.fee")} {money(selected.fee)}</p>
        {selected.note&&<p>{t("bill.actor")} {selected.actor} · {selected.note}</p>}
        {canReview&&<><Field label={t("bill.note")}><textarea rows={4} className="w-full rounded-lg border bg-transparent p-3"
          maxLength={500} value={note} onChange={e=>write(e.target.value)}/></Field>
        <Button disabled={busy||!note.trim()} onClick={save}>{t(selected.decision==="OPEN"?"bill.review":"bill.reopen")}</Button></>}
        {error&&<p role="alert">{error}</p>}
      </div>}
    </Drawer>
  </div>
}
