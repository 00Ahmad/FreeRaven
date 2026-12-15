import { useCallback, useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { ConfirmDialog } from "../ConfirmDialog";
import { SettingRow, SettingsEmptyRow, SettingsGroup, SettingsRows, StatusDot } from "../SettingsPrimitives";
import { useSettingsShell } from "../settings/settings-shell";
import { OfficeConnectorSteps, type ConnectorForm, type ConnectorInstall } from "./OfficeConnectorSteps";
import { addConnector, connectorStateKey, connectorTone, listConnectors, newConnectorCode, removeConnector, type Connector } from "./office-network";

const REFRESH_MS = 10_000;
const EMPTY_FORM: ConnectorForm = { name: "", sites: "" };

/** A Team Cloud's network connectors, for its owner and admins: a small program inside the office carries bots to the
 * sites listed here, and only those. */
export function OfficeNetworkSection() {
  const { ctx } = useSettingsShell();
  const shown = ctx.team && ctx.admin && !ctx.client;
  const [connectors, setConnectors] = useState<Connector[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<ConnectorForm>(EMPTY_FORM);
  const [install, setInstall] = useState<ConnectorInstall | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Connector | null>(null);

  const load = useCallback(() => listConnectors().then(setConnectors, () => setConnectors((current) => current ?? [])), []);
  useEffect(() => {
    if (!shown) return;
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [shown, load]);
  if (!shown) return null;

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await work(); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } finally { setBusy(false); }
  };
  const add = () => act(async () => {
    const made = await addConnector(form.name, form.sites);
    setInstall({ id: made.connector.id, name: made.connector.name, install: made.install });
    setForm(EMPTY_FORM);
  });
  const newCode = (connector: Connector) => act(async () => {
    const made = await newConnectorCode(connector.id);
    setAdding(false);
    setInstall({ id: connector.id, name: connector.name, install: made.install });
  });
  const remove = (connector: Connector) => act(async () => {
    await removeConnector(connector.id);
    if (install?.id === connector.id) { setInstall(null); setAdding(false); }
  });
  const finish = () => { setInstall(null); setAdding(false); };
  const stepsShown = adding || install !== null;
  const installing = install ? connectors?.find((connector) => connector.id === install.id) ?? null : null;

  return (
    <SettingsGroup label={t("officeNetwork.title")} block="office-network" description={t("officeNetwork.description")}
      actions={!stepsShown && <button type="button" className="settings-quiet cursor-pointer" onClick={() => { setAdding(true); setInstall(null); }}>{t("officeNetwork.add")}</button>}>
      {error && <p role="alert" className="px-4 text-[12px] leading-4 text-danger">{error}</p>}
      {stepsShown && <OfficeConnectorSteps form={form} install={install} connector={installing} busy={busy}
        onForm={setForm} onCancel={() => { setAdding(false); setForm(EMPTY_FORM); }} onAdd={() => void add()} onDone={finish} />}
      <SettingsRows>
        {connectors?.length === 0 && <SettingsEmptyRow>{t("officeNetwork.empty")}</SettingsEmptyRow>}
        {connectors?.map((connector) => (
          <div key={connector.id} data-office-connector={connector.id} className="contents">
            <SettingRow title={connector.name}
              subtitle={<><StatusDot tone={connectorTone(connector)} />{t(connectorStateKey(connector))} · <span className="font-mono text-[12px]">{connector.sites.join(", ")}</span></>}>
              <button type="button" className="settings-quiet cursor-pointer" disabled={busy} onClick={() => void newCode(connector)}>{t("officeNetwork.newCode")}</button>
              <button type="button" className="settings-quiet cursor-pointer" data-danger="" disabled={busy} onClick={() => setRemoving(connector)}>{t("officeNetwork.remove")}</button>
            </SettingRow>
          </div>
        ))}
      </SettingsRows>
      <ConfirmDialog open={removing !== null} tone="danger" title={t("officeNetwork.removeTitle", { name: removing?.name ?? "" })} body={t("officeNetwork.removeBody")}
        confirmLabel={t("officeNetwork.remove")} pending={busy} onCancel={() => setRemoving(null)}
        onConfirm={() => { const connector = removing; setRemoving(null); if (connector) void remove(connector); }} />
    </SettingsGroup>
  );
}
