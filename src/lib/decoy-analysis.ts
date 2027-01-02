/** Rule-based reading of a decoy session. Every technique carries the evidence that triggered it. */
export interface DecoyEventView {
  kind: string;
  data: unknown;
}
export type DecoyData = Partial<Record<"username" | "password" | "input" | "url" | "sha256" | "method" | "path" | "userAgent", string>>;

/** Matches a program only where a shell would run it, so `grep id` or `chmod +w` does not count as discovery. */
const runs = (names: string) =>
  new RegExp(`(?:^|[;&|(\`\\n]|\\b(?:sudo|busybox|nohup|exec|xargs|then|do)\\s|-c\\s+["'])\\s*(?:[^\\s;&|(]*/)?(?:${names})(?![\\w./-])`);

const COMMAND_RULES: [RegExp, string, string][] = [
  [runs("wget|curl|tftp|ftpget|scp"), "T1105", "Ingress Tool Transfer"],
  [runs("uname|lscpu|nproc|hostname"), "T1082", "System Information Discovery"],
  [/\/proc\/(cpuinfo|meminfo|version)/, "T1082", "System Information Discovery"],
  [runs("whoami|id|w|who|last"), "T1033", "System Owner/User Discovery"],
  [runs("ps|top|pgrep"), "T1057", "Process Discovery"],
  [runs("ifconfig|netstat|ss|route|ip\\s+(?:a|addr|r|route)"), "T1016", "System Network Configuration Discovery"],
  [/authorized_keys/, "T1098.004", "SSH Authorized Keys"],
  [/\bcrontab\b|\/etc\/cron/, "T1053.003", "Cron"],
  [/\/etc\/shadow/, "T1003.008", "/etc/passwd and /etc/shadow"],
  [/\b(id_rsa|id_ed25519)\b|\.aws\/credentials/, "T1552.001", "Credentials In Files"],
  [/\bhistory\s+-c\b|HISTFILE|\.bash_history/, "T1070.003", "Clear Command History"],
  [/\b(xmrig|minerd|stratum\+tcp)\b/, "T1496", "Resource Hijacking"],
];

export function analyzeSession(sourceIp: string, events: DecoyEventView[]) {
  const techniques = new Map<string, { id: string; name: string; evidence: string }>();
  const hit = (id: string, name: string, evidence: string) => {
    if (!techniques.has(id)) techniques.set(id, { id, name, evidence });
  };
  const iocs = new Set([sourceIp]);

  let failed = 0;
  for (const e of events) {
    const d = e.data as DecoyData;
    if (e.kind === "login_failed" && ++failed === 3) hit("T1110", "Brute Force", "3 or more failed logins");
    if (e.kind === "command" && d.input) {
      hit("T1059.004", "Unix Shell", d.input);
      for (const [re, id, name] of COMMAND_RULES) if (re.test(d.input)) hit(id, name, d.input);
      for (const url of d.input.match(/\b(?:https?|ftp|tftp):\/\/[^\s"'`;|<>&)]+/g) ?? []) iocs.add(url);
    }
    if (e.kind === "file") {
      if (d.url) {
        hit("T1105", "Ingress Tool Transfer", d.url);
        iocs.add(d.url);
      }
      if (d.sha256) iocs.add(d.sha256);
    }
  }
  return { techniques: [...techniques.values()], iocs: [...iocs] };
}
