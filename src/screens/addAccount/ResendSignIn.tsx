import { useId, useState } from "react";
import { CircleCheck } from "lucide-react";
import { providerById } from "../../data/providers";
import { Button, Icon, Select, TextInput } from "../../design-system/atoms";
import { Field, ProviderKind, ScreenHeading, SectionHeader, ShortcutHint } from "../../design-system/molecules";
import { DomainList } from "../../design-system/organisms";
import { FlowLayout } from "../../design-system/templates";
import { useStore } from "../../state/store";
import { resendConnections, resendSender, useAddAccount } from "../../state/addAccount";
import styles from "./AddAccount.module.css";
import { Footnote, SetupProblem } from "./parts";

/** Shows a key's prefix and last three characters only, e.g. re_••••7Qx. */
export function maskKey(key: string) {
  if (key.length <= 6) return key;
  return `${key.slice(0, 3)}${"•".repeat(Math.max(0, key.length - 6))}${key.slice(-3)}`;
}

/** Resend: an API key, then which domains to receive mail for. */
export function ResendSignIn() {
  const f = useAddAccount();
  const { letter, name } = providerById("resend");
  const senderId = useId();
  const first = f.resend.domains.find((d) => d.chosen);
  const connectionId = useId();
  const keyId = useId();
  const [editing, setEditing] = useState(false);
  const { status, domains, key, cursor, sourceAccount } = f.resend;
  const saved = resendConnections(useStore((s) => s.accounts));
  const chosen = first ? 1 : 0;

  return (
    <FlowLayout gap={24}>
      <ProviderKind letter={letter} name={name} />
      <ScreenHeading title="Connect Resend" sub={saved.length
        ? "Reuse a saved connection or enter a different full-access key. Choose the domain for this inbox."
        : "Paste a full-access API key, then choose the domain for this inbox."} />
      {saved.length > 0 && (
        <Field htmlFor={connectionId} label="Resend connection" note={sourceAccount ? f.resend.problem : undefined} noteTone="error">
          <Select id={connectionId} variant="field" aria-label="Resend connection" value={sourceAccount ?? ""} disabled={f.busy}
            options={[
              ...saved.map((a) => ({ value: a.id, label: a.address })),
              { value: "", label: "Use a different API key" },
            ]}
            onChange={(id) => void f.checkResendKey("", id || undefined)} />
        </Field>
      )}
      {sourceAccount && status === "idle" && <span role="status">Checking saved connection…</span>}
      {!sourceAccount && <Field
        label="API key"
        htmlFor={keyId}
        help="Full access, all domains · resend.com/api-keys"
        note={
          status === "works"
            ? `Found ${domains.length} ${domains.length === 1 ? "domain" : "domains"} on this key.`
            : status === "bad"
              ? f.resend.problem
              : undefined
        }
        noteTone={status === "bad" ? "error" : "ok"}
      >
        <TextInput
          id={keyId}
          disabled={f.busy}
          data-paste-target
          autoComplete="off"
          placeholder="re_…"
          invalid={status === "bad"}
          value={editing ? key : maskKey(key)}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          onChange={(e) => void f.checkResendKey(e.target.value)}
          trailing={
            status === "works" && (
              <span className={styles.keyWorks}>
                <Icon icon={CircleCheck} size={16} tone="ai" />
                Key works
              </span>
            )
          }
        />
      </Field>}
      {status === "works" && (
        <>
          <div className={styles.listHead}>
            <SectionHeader
              label="Receive mail for"
              right={
                <span className={styles.count}>
                  {chosen} of {domains.length} chosen
                </span>
              }
            />
          </div>
          <DomainList
            domains={domains}
            cursor={cursor}
            onToggle={f.toggleDomain}
            onAddresses={f.setDomainAddresses}
            onCursor={(i) => useAddAccount.setState((s) => ({ resend: { ...s.resend, cursor: i } }))}
          />
          {first && !first.addresses.length && (
            <Field label="Default sender" htmlFor={senderId}>
              <TextInput id={senderId} autoComplete="off" placeholder="admin"
                value={first.sender ?? ""} trailing={<span>@{first.name}</span>}
                onChange={(e) => f.setSender(domains.indexOf(first), e.target.value)} />
            </Field>
          )}
        </>
      )}
      <SetupProblem />
      <div className={styles.actions}>
        <Button variant="primary" size="lg" shortcut="↵" disabled={!first || !resendSender(first)} busy={f.busy} onClick={() => void f.connect()}>
          {f.busy ? "Connecting…" : chosen ? "Connect 1 domain" : "Connect"}
        </Button>
        {status === "works" && <ShortcutHint keys="Space" label="Choose or skip a domain" />}
      </div>
      <Footnote>Your API key is stored in the macOS Keychain. Moss uses it only to fetch and send mail for these domains.</Footnote>
    </FlowLayout>
  );
}
