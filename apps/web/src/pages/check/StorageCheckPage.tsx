import { useEffect, useState } from "react";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { Button } from "../../ui/Button";
import { Card, Rows, SectionTitle } from "../../ui/Card";
import { askToPersist, checkOnce, persisted, type StorageReport } from "./storage";

const s = strings.storageCheck;

function yesNo(value: boolean | null): string {
  if (value === null) return s.unknown;
  return value ? s.yes : s.no;
}

function megabytes(bytes: number | null): string {
  return bytes === null ? s.unknown : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 px-4 py-2">
      <span className="text-body text-ink">{label}</span>
      <span className="text-right text-body text-ink-secondary">{value}</span>
    </div>
  );
}

/** The storage check (T3.3): on staging from its branch only, never merged. */
export function StorageCheckPage() {
  const [report, setReport] = useState<StorageReport | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [answer, setAnswer] = useState<boolean | null | undefined>(undefined);
  const [after, setAfter] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    checkOnce().then(setReport, (error: unknown) => setProblem(String(error)));
  }, []);

  const ask = async () => {
    setAnswer(await askToPersist());
    setAfter(await persisted());
  };

  const summary = report
    ? [
        `${s.installed}: ${yesNo(report.installed)}`,
        `${s.persisted}: ${yesNo(report.persisted)}`,
        `${s.persistAnswer}: ${answer === undefined ? s.notAsked : yesNo(answer)}${
          answer === undefined ? "" : ` (${yesNo(after)})`
        }`,
        `${s.usage}: ${megabytes(report.usage)} / ${megabytes(report.quota)}`,
        `${s.visits}: ${report.visits.length}`,
        `${s.sample}: ${report.sample}`,
        `${s.localStorage}: ${report.marker}`,
        `${navigator.userAgent}`,
        ...report.visits.map(
          (v) => `${v.at} ${v.installed ? s.homeScreen : s.browser} ${yesNo(v.persisted)}`,
        ),
      ].join("\n")
    : "";

  return (
    <SignedInFrame
      place="more"
      title={s.title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {() => (
        <div className="flex flex-col gap-4">
          <p className="text-body text-ink-secondary">{s.intro}</p>
          {problem ? <p className="text-body text-danger">{s.failed(problem)}</p> : null}
          {report ? (
            <>
              <Card flush>
                <Rows>
                  <Line label={s.installed} value={yesNo(report.installed)} />
                  <Line label={s.persisted} value={yesNo(report.persisted)} />
                  <Line
                    label={s.persistAnswer}
                    value={answer === undefined ? s.notAsked : yesNo(answer)}
                  />
                  <Line
                    label={s.usage}
                    value={`${megabytes(report.usage)} / ${megabytes(report.quota)}`}
                  />
                  <Line label={s.visits} value={String(report.visits.length)} />
                  <Line
                    label={s.firstVisit}
                    value={report.visits[0] ? new Date(report.visits[0].at).toLocaleString() : ""}
                  />
                  <Line
                    label={s.sample}
                    value={
                      report.sample === "intact"
                        ? s.sampleIntact
                        : report.sample === "written"
                          ? s.sampleWritten
                          : s.sampleBroken
                    }
                  />
                  <Line
                    label={s.localStorage}
                    value={report.marker === "present" ? s.present : s.absent}
                  />
                </Rows>
              </Card>
              <Button variant="secondary" full onClick={() => void ask()}>
                {s.ask}
              </Button>
              <Button
                variant="primary"
                full
                onClick={() =>
                  void navigator.clipboard.writeText(summary).then(() => setCopied(true))
                }
              >
                {copied ? s.copied : s.copy}
              </Button>
              <SectionTitle>{s.history}</SectionTitle>
              <Card flush>
                <Rows>
                  {report.visits
                    .slice(-12)
                    .reverse()
                    .map((v) => (
                      <Line
                        key={v.at}
                        label={new Date(v.at).toLocaleString()}
                        value={`${v.installed ? s.homeScreen : s.browser} · ${yesNo(v.persisted)}`}
                      />
                    ))}
                </Rows>
              </Card>
            </>
          ) : null}
        </div>
      )}
    </SignedInFrame>
  );
}
