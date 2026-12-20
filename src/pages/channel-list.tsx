"use client";
import * as React from "react";
import { ResourcePage } from "@neton/application-front-resource";
import { useT } from "@neton/application-front-runtime/i18n";

/** 支付渠道按 code 唯一，直接在渠道页配置。 */
export default function Page() {
  const t = useT("payment");
  const status = [{ label: t("common.status.enabled"), value: 1 }, { label: t("common.status.disabled"), value: 0 }];
  const displayModes = [
    { label: t("channel.displayMode.redirect"), value: "REDIRECT_URL" },
    { label: t("channel.displayMode.qrCode"), value: "QR_CODE" },
    { label: t("channel.displayMode.sdkParams"), value: "SDK_PARAMS" },
  ];
  return <ResourcePage config={{
    resourceKey: "pay-channel",
    errorNamespace: "payment",
    eyebrow: t("channel.eyebrow"),
    title: t("channel.title"),
    description: t("channel.description"),
    endpoint: "/pay/channel",
    permissions: { page: "pay:channel:query", create: "pay:channel:create", update: "pay:channel:update", delete: "pay:channel:delete" },
    detailFields: [
      { key: "id", label: t("channel.field.id"), format: "mono" },
      { key: "code", label: t("common.field.channelCode"), format: "mono" },
      { key: "platformCode", label: t("channel.field.platformCode"), format: "mono" },
      { key: "method", label: t("channel.field.method"), format: "mono" },
      { key: "displayMode", label: t("channel.field.displayMode") },
      { key: "platformChannelId", label: t("channel.field.platformChannelId"), format: "mono" },
      { key: "feeRate", label: t("channel.field.feeRate") },
      { key: "status", label: t("common.field.status"), format: "status" },
      { key: "remark", label: t("common.field.remark") },
      { key: "createdAt", label: t("common.field.createdAt"), format: "date" },
    ],
    fields: [
      { key: "code", label: t("common.field.channelCode"), required: true, format: "mono", placeholder: t("channel.placeholder.code") },
      { key: "platformCode", label: t("channel.field.platformCode"), required: true, format: "mono", placeholder: t("channel.placeholder.platformCode") },
      { key: "method", label: t("channel.field.method"), required: true, format: "mono", placeholder: t("channel.placeholder.method") },
      { key: "displayMode", label: t("channel.field.displayMode"), type: "select", defaultValue: "REDIRECT_URL", options: displayModes, table: false },
      { key: "platformChannelId", label: t("channel.field.platformChannelId"), table: false, placeholder: t("channel.placeholder.platformChannelId") },
      { key: "config", label: t("channel.field.config"), type: "textarea", required: true, table: false, hint: t("channel.hint.config"), placeholder: '{"appId":"...","privateKey":"..."}' },
      { key: "feeRate", label: t("channel.field.feeRate"), type: "number", defaultValue: 0 },
      { key: "status", label: t("common.field.status"), type: "select", defaultValue: 1, format: "status", options: status },
      { key: "remark", label: t("common.field.remark"), type: "textarea", table: false },
      { key: "createdAt", label: t("common.field.createdAt"), format: "date" },
      { key: "code", label: t("common.field.channelCode"), filter: true, table: false },
      { key: "status", label: t("common.field.status"), filter: true, table: false, type: "select", options: status },
    ],
  }} />;
}
