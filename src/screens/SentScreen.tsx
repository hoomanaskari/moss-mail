import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { Send } from "lucide-react";
import { PageTitle, SectionLabel } from "../design-system/atoms";
import { EmptyState, Notice, ShortcutHint, ThreadRow } from "../design-system/molecules";
import { ShortcutBar, TopBar } from "../design-system/organisms";
import { AppFrame } from "../design-system/templates";
import { doneGroups } from "../lib/done";
import { moveSentCursor, openFromSent, useSent, visibleSent } from "../state/sent";
import { accountFor, useStore } from "../state/store";
import { useScreenKeys } from "../state/useScreenKeys";
import styles from "./DoneScreen.module.css";

const hints = [
  { keys: "↵", label: "Open" },
  { keys: "C", label: "New email" },
  { keys: "/", label: "Search" },
  { keys: "Esc", label: "Back" },
];

/** The engine sends this many. */
const shownAtMost = 200;

/** The conversations you wrote in, newest first. Reached from ⌘K. */
export function SentScreen() {
  // Only what this screen shows, so a change elsewhere doesn't redraw it.
  const s = useStore(
    useShallow((x) => ({
      accountFilter: x.accountFilter,
      // Rows show each account's letter and colour.
      accounts: x.accounts,
      leave: x.leave,
      compose: x.compose,
      openSearch: x.openSearch,
    })),
  );
  const { threads, cursorId } = useSent();
  const list = visibleSent(threads, s.accountFilter);
  const groups = doneGroups(list, Date.now(), (t) => t.lastMessageAt);

  const selectedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [cursorId]);

  useScreenKeys((k) => {
    if (k.key === "escape") return s.leave(), true;
    if (k.mod) return;
    if (k.key === "arrowdown") return moveSentCursor(1), true;
    if (k.key === "arrowup") return moveSentCursor(-1), true;
    if ((k.key === "enter" || k.key === "o") && cursorId) return openFromSent(cursorId), true;
    if (k.key === "c") return s.compose("new"), true;
    if (k.key === "/") return s.openSearch(), true;
  });

  const filter = s.accountFilter;
  return (
    <AppFrame
      topBar={
        <TopBar
          title={<PageTitle>{filter === "all" ? "Sent" : `Sent from ${accountFor(filter).name}`}</PageTitle>}
          right={<ShortcutHint keys="Esc" label="Back" tone="ink-2" onClick={s.leave} />}
        />
      }
      footer={<ShortcutBar hints={hints} />}
    >
      <div className={styles.column}>
        <Notice variant="plain" icon={Send}>
          Conversations you wrote in, newest first, whether they’re done or still open.
        </Notice>
        <div className={styles.list} role="listbox" aria-label="Sent">
          {!list.length && (
            <EmptyState
              icon={Send}
              title="Nothing sent yet"
              description="Emails you send show here, with the conversation they belong to."
              steps={[{ keys: "Esc", label: "Back", onClick: s.leave }]}
            />
          )}
          {groups.map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              <div className={styles.heading}>
                <SectionLabel>{g.title}</SectionLabel>
              </div>
              {g.threads.map((t) => {
                const a = accountFor(t.accountId);
                const selected = t.id === cursorId;
                return (
                  <ThreadRow
                    key={t.id}
                    ref={selected ? selectedRef : undefined}
                    account={{ letter: a.letter, color: a.color }}
                    from={t.from.name}
                    subject={t.subject}
                    summary={t.summary}
                    time={t.time}
                    // You wrote it, so nothing here asks for your reply.
                    section="info"
                    selected={selected}
                    onOpen={() => openFromSent(t.id)}
                    actions={<ShortcutHint keys="↵" label="Open" tone="ink-2" gap={6} onClick={() => openFromSent(t.id)} />}
                  />
                );
              })}
            </div>
          ))}
          {list.length >= shownAtMost && <p className={styles.more}>Older sent emails are in your provider’s Sent folder.</p>}
        </div>
      </div>
    </AppFrame>
  );
}
