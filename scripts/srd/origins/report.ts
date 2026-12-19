/**
 * Collects the lines of the build report and the failed checks. Checks that
 * pass are printed unless `quiet` (many per-item checks): their number is
 * summed up at the end of the section instead.
 */
export class Report {
  readonly lines: string[] = [];
  readonly failures: string[] = [];
  private quietPassed = 0;

  log(line = ''): void {
    this.lines.push(line);
  }

  info(line: string): void {
    this.lines.push(`  info: ${line}`);
  }

  section(title: string): void {
    this.flushQuiet();
    this.lines.push('', title);
  }

  check(ok: boolean, message: string, quiet = false): void {
    if (!ok) {
      this.failures.push(message);
      this.lines.push(`  [FAIL] ${message}`);
    } else if (quiet) this.quietPassed += 1;
    else this.lines.push(`  [ok] ${message}`);
  }

  fail(message: string): void {
    this.check(false, message);
  }

  /** Prints how many quiet checks passed since the last call. */
  flushQuiet(label = 'per-item checks passed'): void {
    if (this.quietPassed > 0) this.lines.push(`  [ok] ${this.quietPassed} ${label}`);
    this.quietPassed = 0;
  }
}
