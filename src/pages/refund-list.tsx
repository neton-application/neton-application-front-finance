"use client";
import * as React from "react"; import { ResourcePage } from "@neton/application-front-resource";
import { useT } from "@neton/application-front-runtime/i18n";
import { apiWrite } from "@neton/application-front-runtime/client";
import { usePermission, useQueryClient } from "@neton/application-front-runtime/client-context";
import { useDescribeError } from "@neton/application-front-runtime/errors";
import { RefundMonitor } from "./refund-monitor";
export default function Page(){
 const [selected,select]=React.useState<{id:number;number:string}|null>(null);
 const t=useT("finance");
 const canSync=usePermission("pay:refund:sync");
 const client=useQueryClient();
 const describeError=useDescribeError("finance");
 const options=[1,2,3,4,5,6].map(value=>({value,label:t("refund.status."+value)}));
 async function sync(id:number){
  try{
   const r=await apiWrite<{status:number}>(`/admin/pay/refund/sync/${id}`,"POST",{});
   window.alert(t("refund.status."+r.status));
   void client.invalidateQueries({queryKey:["refund-alerts"]});
   void client.invalidateQueries({queryKey:["pay-refund"]});
   void client.invalidateQueries({queryKey:["pay-order"]});
  }catch(cause){window.alert(describeError(cause));}
 }
 const canReview=usePermission("pay:refund:review");
 const results=["NOT_FOUND","UNKNOWN","UNAVAILABLE","MISMATCH","ERROR","ACCEPTED","LATE_PENDING","LATE_SUCCESS","SUCCESS","CLOSED"]
  .map(value=>({value,label:t("refund.result."+value)}));
 async function review(row:Record<string,unknown>,action:string){
  const note=window.prompt(t("refund.evidence",{number:String(row.merchantRefundId)}))?.trim();
  if(!note)return;
  if(note.length<8||note.length>500){window.alert(t("refund.invalid"));return;}
  if(!window.confirm(t("refund.confirm."+action,{number:String(row.merchantRefundId)})))return;
  try{
   const result=await apiWrite<{status:number}>(`/admin/pay/refund/review/${row.id}`,"POST",{
    version:Number(row.checkCount??0),note,action
   });
   window.alert(t("refund.status."+result.status));
   if(action==="RECOVER"&&result.status===2)select({id:Number(row.id),number:String(row.merchantRefundId)});
  }catch(cause){window.alert(t("refund.denied")+" "+describeError(cause));}
  finally{void client.invalidateQueries();}
 }
 const detail=[
  {key:"checkCount",label:t("refund.version")},
  {key:"lastResult",label:t("refund.result"),format:"status" as const,options:results},
  {key:"checkedAt",label:t("refund.checked"),format:"date" as const},
  {key:"releasedAt",label:t("refund.released"),format:"date" as const},
  {key:"reviewer",label:t("refund.actor")},
  {key:"reviewNote",label:t("refund.note")},
  {key:"id",label:t("refund.field.id"),format:"mono" as const},{key:"orderId",label:t("refund.field.orderId"),format:"mono" as const},{key:"merchantRefundId",label:t("refund.field.merchantRefundId"),format:"mono" as const},{key:"channelCode",label:t("common.field.channel"),format:"mono" as const},{key:"channelRefundNo",label:t("refund.field.channelRefundNo"),format:"mono" as const},{key:"payPrice",label:t("refund.field.payPrice"),format:"money" as const},{key:"refundPrice",label:t("refund.field.refundPrice"),format:"money" as const},{key:"reason",label:t("refund.field.reason")},{key:"status",label:t("common.field.status"),format:"status" as const,options},{key:"successTime",label:t("common.field.successTime"),format:"date" as const},{key:"createdAt",label:t("common.field.createdAt"),format:"date" as const}];
 return <>{canReview&&<RefundMonitor selected={selected} select={select}/>}<ResourcePage config={{resourceKey:"pay-refund",errorNamespace:"finance",eyebrow:t("refund.eyebrow"),title:t("refund.title"),description:t("refund.description"),endpoint:"/pay/refund",readOnly:true,permissions:{page:"pay:refund:query"},detailFields:detail,
 rowActions:(row)=>{
  const status=Number(row.status);
  const action=(name:string)=>({label:t("refund."+name),onClick:()=>{void review(row,name);}});
  const eligible=row.lastResult==="NOT_FOUND"&&Number(row.checkCount)>=2&&!row.channelRefundNo&&Number(row.createdAt)>0&&Date.now()-Number(row.createdAt)>=86400000;
  return {primary:[
   ...(canSync&&[1,4,6].includes(status)?[{label:t("refund.sync"),onClick:()=>{void sync(Number(row.id));}}]:[]),
   ...(canReview&&status===6?[action("KEEP")]:[]),
   ...(canReview&&status===6&&eligible?[action("RELEASE")]:[]),
   ...(canReview&&status===5?[action("RECOVER")]:[])
  ],more:canReview?[{label:t("monitor.history"),onClick:()=>select({id:Number(row.id),number:String(row.merchantRefundId)})}]:[]};
 },
 fields:[{key:"lastResult",label:t("refund.result"),format:"status",options:results},{key:"merchantRefundId",label:t("refund.field.merchantRefundId"),format:"mono"},{key:"orderId",label:t("refund.field.order"),format:"mono"},{key:"refundPrice",label:t("refund.field.refundPrice"),format:"money"},{key:"channelCode",label:t("common.field.channel"),format:"mono"},{key:"status",label:t("common.field.status"),format:"status" as const,options},{key:"createdAt",label:t("common.field.createdAt"),format:"date"},{key:"merchantRefundId",label:t("refund.field.merchantRefundId"),filter:true,table:false},{key:"channelCode",label:t("common.field.channelCode"),filter:true,table:false},{key:"status",label:t("common.field.status"),type:"select",options,filter:true,table:false}]}}/></>}
