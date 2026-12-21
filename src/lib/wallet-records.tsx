"use client";

import * as React from "react";
import { apiFetch } from "@neton/application-front-runtime/client";
import { usePermission, useQuery } from "@neton/application-front-runtime/client-context";
import { useDescribeError } from "@neton/application-front-runtime/errors";
import { useT } from "@neton/application-front-runtime/i18n";
import { formatDateTime, formatMoney, type PageResponse } from "@neton/application-front-runtime/types";
import {
  Button, DataTable, Drawer, Field, FilterPanel, Input, PageHeader, Pagination, Select, type DataColumn,
} from "@neton/application-front-kit";

type Kind = "transactions" | "recharges";
interface RecordBase {
  id: string;
  walletId: string;
  userId?: string;
  createdAt: number;
}
interface Transaction extends RecordBase {
  bizType: number; bizId: string; title: string; price: number; balance: number;
}
interface Recharge extends RecordBase {
  packageId?: string; payOrderId?: string; payChannelCode?: string;
  payPrice: number; totalPrice: number; bonusPrice: number; refundTotalPrice: number;
  payStatus: number; refundStatus: number; updatedAt: number;
}
type Row = Transaction | Recharge;
type Filters = Record<string, string>;
const businessTypes = [1, 2, 200, 300, 301, 302, 303, 400, 401, 402, 500, 501, 502];
const date = (value: number) => value ? formatDateTime(value) : "—";

export function WalletRecords({ kind }: { kind: Kind }) {
  const t = useT("finance");
  const describeError = useDescribeError("finance");
  const tx = kind === "transactions";
  const allowed = usePermission(tx ? "pay:wallet-transaction:query" : "pay:wallet-recharge:query");
  const title = t(tx ? "menu.pay/wallet/transaction/index" : "menu.pay/wallet/recharge/index");
  const [draft, setDraft] = React.useState<Filters>({});
  const [filters, setFilters] = React.useState<Filters>({});
  const [page, setPage] = React.useState(1);
  const [size, setSize] = React.useState(20);
  const [selected, setSelected] = React.useState<Row | null>(null);
  const params = new URLSearchParams({pageNo: String(page), pageSize: String(size)});
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  const result = useQuery({
    queryKey: ["pay-wallet-record", kind, page, size, filters],
    queryFn: () => apiFetch<PageResponse<Row>>("/admin/pay/wallet-record/" + kind + "?" + params),
    enabled: allowed,
  });

  const business = (code: number) => businessTypes.includes(code) ? t("records.biz." + code) : String(code);
  const status = (prefix: string, code: number, max: number) =>
    code >= 0 && code <= max ? t("records." + prefix + "." + code) : String(code);
  const idField = (key: string, label: string) => (
    <div className="min-w-36 flex-1"><Field label={t(label)}>
      <Input inputMode="numeric" pattern="[0-9]*" value={draft[key] ?? ""}
        onChange={e => setDraft({...draft, [key]: e.target.value.trim()})}/>
    </Field></div>
  );
  const choices = (key: string, label: string, prefix: string, codes: number[]) => (
    <div className="w-44"><Field label={t(label)}>
      <Select value={draft[key] ?? ""} onChange={e => setDraft({...draft, [key]: e.target.value})}>
        <option value="">{t(prefix === "biz" ? "records.allTypes" : "common.filter.allStatus")}</option>
        {codes.map(code => <option key={code} value={code}>{t("records." + prefix + "." + code)}</option>)}
      </Select>
    </Field></div>
  );
  const columns: DataColumn<Row>[] = [
    {key:"id", header:t(tx ? "records.txId" : "records.rechargeId"), cell:r => r.id},
    {key:"userId", header:t("common.field.userId"), cell:r => r.userId ?? "—"},
    {key:"walletId", header:t("common.field.walletId"), cell:r => r.walletId},
  ];
  if (tx) {
    columns.push(
      {key:"bizType", header:t("records.bizType"), cell:r => "bizType" in r && business(r.bizType)},
      {key:"bizId", header:t("records.bizId"), cell:r => "bizId" in r && r.bizId},
      {key:"price", header:t("records.price"), cell:r => "price" in r &&
        <span className="font-semibold tabular-nums">{r.price > 0 ? "+" : ""}{formatMoney(r.price)}</span>},
      {key:"balance", header:t("records.balance"), cell:r => "balance" in r && formatMoney(r.balance)},
    );
  } else {
    columns.push(
      {key:"payOrderId", header:t("records.payOrderId"), cell:r => "payOrderId" in r ? r.payOrderId ?? "—" : "—"},
      {key:"payPrice", header:t("records.payPrice"), cell:r => "payPrice" in r && formatMoney(r.payPrice)},
      {key:"bonus", header:t("records.bonus"), cell:r => "bonusPrice" in r && formatMoney(r.bonusPrice)},
      {key:"total", header:t("records.total"), cell:r => "totalPrice" in r && formatMoney(r.totalPrice)},
      {key:"payment", header:t("records.payment"), cell:r => "payStatus" in r && status("pay", r.payStatus, 2)},
      {key:"refund", header:t("records.refund"), cell:r => "refundStatus" in r && status("refund", r.refundStatus, 2)},
    );
  }
  columns.push({key:"createdAt", header:t("common.field.createdAt"), cell:r => date(r.createdAt)});
  const fields = [...columns];
  columns.push({key:"actions", header:t("common.field.actions"), cell:r =>
    <Button variant="outline" onClick={() => setSelected(r)}>{t("common.action.detail")}</Button>});

  if (!allowed) return <p>{t("records.forbidden")}</p>;
  return <div className="space-y-4">
    <PageHeader eyebrow={t("wallet.eyebrow")} title={title} description={t("records." + kind)}
      actions={<Button variant="outline" onClick={() => result.refetch()}>{t("common.action.refresh")}</Button>}/>
    <FilterPanel onSubmit={e => {
      e.preventDefault();
      if (page === 1 && JSON.stringify(draft) === JSON.stringify(filters)) void result.refetch();
      setPage(1); setFilters({...draft});
    }}>
      <div className="flex flex-wrap items-end gap-3">
        {idField("userId","common.field.userId")}{idField("walletId","common.field.walletId")}
        {tx ? <>
          {idField("bizId","records.bizId")}
          {choices("bizType","records.bizType","biz",businessTypes)}
        </> : <>
          {idField("id","records.rechargeId")}{idField("payOrderId","records.payOrderId")}
          {choices("payStatus","records.payment","pay",[0,1,2])}
          {choices("refundStatus","records.refund","refund",[0,1,2])}
        </>}
        <Button type="button" variant="outline" onClick={() => {setPage(1);setDraft({});setFilters({})}}>{t("common.action.reset")}</Button>
        <Button type="submit">{t("common.action.search")}</Button>
      </div>
    </FilterPanel>
    <section className="front-surface overflow-hidden rounded-2xl">
      <DataTable columns={columns} rows={result.data?.list ?? []} rowKey={r => r.id}
        loading={result.isPending} error={result.error ? describeError(result.error) : null} minWidth={tx ? 1060 : 1280}/>
      <Pagination page={page} pageSize={size} total={result.data?.total ?? 0} loading={result.isFetching}
        onPageChange={setPage} onPageSizeChange={v => {setSize(v); setPage(1)}}/>
    </section>
    <Drawer open={!!selected} onClose={() => setSelected(null)} title={title + " · " + t("common.action.detail")}>
      {selected && <dl className="grid grid-cols-2 gap-4 break-words">
        {fields.map(field => <div key={field.key}><dt className="text-sm text-[var(--muted-foreground)]">{field.header}</dt>
          <dd>{field.cell(selected)}</dd></div>)}
        {"bizType" in selected ? <div className="col-span-2"><dt>{t("common.field.title")}</dt><dd>{selected.title}</dd></div> : <>
          <div><dt>{t("records.packageId")}</dt><dd>{selected.packageId ?? "—"}</dd></div>
          <div><dt>{t("common.field.channel")}</dt><dd>{selected.payChannelCode || "—"}</dd></div>
          <div><dt>{t("records.refundAmount")}</dt><dd>{formatMoney(selected.refundTotalPrice)}</dd></div>
          <div><dt>{t("wallet.field.updatedAt")}</dt><dd>{date(selected.updatedAt)}</dd></div>
        </>}
      </dl>}
    </Drawer>
  </div>;
}
