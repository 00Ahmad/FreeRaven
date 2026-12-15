import { t } from "@/lib/i18n";
import { CommandLine, SETTINGS_INPUT, SettingsField, SettingsFormFoot, SettingsRows, StatusDot } from "../SettingsPrimitives";
import { Step, Steps, type StepState } from "./NumberedSteps";
import { connectorStateKey, connectorStep, connectorTone, type Connector, type Install } from "./office-network";

export interface ConnectorForm { name: string; sites: string }
export interface ConnectorInstall { id: string | null; name: string; install: Install }

const stateOf = (step: number, at: number): StepState => (step < at ? "done" : step === at ? "now" : "later");

function NameAndSites({ form, busy, onChange, onCancel, onAdd }: { form: ConnectorForm; busy: boolean; onChange: (form: ConnectorForm) => void; onCancel: () => void; onAdd: () => void }) {
  return <div data-office-network-form="" className="flex flex-col gap-3">
    <SettingsField label={t("officeNetwork.form.name")}>
      <input className={SETTINGS_INPUT} value={form.name} maxLength={60} placeholder={t("officeNetwork.form.namePlaceholder")} onChange={(event) => onChange({ ...form, name: event.target.value })} autoFocus />
    </SettingsField>
    <SettingsField label={t("officeNetwork.form.sites")} hint={t("officeNetwork.form.sitesHint")}>
      <textarea className={`${SETTINGS_INPUT} h-20 py-1.5 font-mono text-[12px]`} value={form.sites} placeholder={"snipeit.corp:443\nhelpdesk.corp:443"} onChange={(event) => onChange({ ...form, sites: event.target.value })} />
    </SettingsField>
    <div className="flex items-center justify-end gap-2">
      <button type="button" className="settings-quiet cursor-pointer" onClick={onCancel}>{t("common.cancel")}</button>
      <button type="button" className="ui-button ui-button-sm ui-button-primary" disabled={busy || !form.name.trim() || !form.sites.trim()} onClick={onAdd}>{t("officeNetwork.form.create")}</button>
    </div>
  </div>;
}

function DownloadAndRun({ install }: { install: Install }) {
  return <div data-office-network-install="" className="flex flex-col gap-3">
    <ol className="flex list-decimal flex-col gap-2 ps-4 text-[13px] leading-[18px] text-ink-secondary">
      <li>{t("officeNetwork.install.download")} <a className="text-accent-text underline underline-offset-2" href={install.download} download>network-connector.mjs</a></li>
      <li>{t("officeNetwork.install.run")}<div className="mt-1"><CommandLine command={install.run} copyLabel={t("officeNetwork.install.copy")} /></div></li>
    </ol>
    <div className="text-[12px] leading-4 text-ink-secondary">{t("officeNetwork.install.once")}</div>
  </div>;
}

function ConnectedLine({ connector }: { connector: Connector | null }) {
  if (!connector) return null;
  return <p data-office-network-connected={connector.online ? "online" : "waiting"} className="text-[13px] leading-[18px] text-ink-secondary">
    <StatusDot tone={connectorTone(connector)} />{t(connectorStateKey(connector))}
  </p>;
}

export function OfficeConnectorSteps({ form, install, connector, busy, onForm, onCancel, onAdd, onDone }: {
  form: ConnectorForm; install: ConnectorInstall | null; connector: Connector | null; busy: boolean;
  onForm: (form: ConnectorForm) => void; onCancel: () => void; onAdd: () => void; onDone: () => void;
}) {
  const at = connectorStep(install !== null, connector);
  return <SettingsRows>
    <div data-office-network-steps={at} className="px-4 py-3">
      <Steps>
        <Step n={1} title={t("officeNetwork.add")} state={stateOf(1, at)}>
          {install ? <p className="text-[13px] leading-[18px] text-ink-secondary">{install.name}</p>
            : <NameAndSites form={form} busy={busy} onChange={onForm} onCancel={onCancel} onAdd={onAdd} />}
        </Step>
        <Step n={2} title={t("officeNetwork.install.title", { name: install?.name ?? (form.name.trim() || t("officeNetwork.form.namePlaceholder")) })} state={stateOf(2, at)}>
          {install && <DownloadAndRun install={install.install} />}
        </Step>
        <Step n={3} title={t("keys.connected")} state={at === 3 ? "done" : stateOf(3, at)}>
          <ConnectedLine connector={connector} />
        </Step>
      </Steps>
    </div>
    {install && <SettingsFormFoot><button type="button" className="ui-button ui-button-sm" onClick={onDone}>{t("common.done")}</button></SettingsFormFoot>}
  </SettingsRows>;
}
