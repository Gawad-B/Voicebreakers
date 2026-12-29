const SLOTS = 4;

interface TimerExt {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

/** Times whole frames on the GPU with a fixed ring of queries. */
export class GpuTimer {
  private readonly ext: TimerExt | null;
  private readonly queries: WebGLQuery[] = [];
  private head = 0;
  private pending = 0;
  private stale = 0;
  private open = false;

  private readonly gl: WebGL2RenderingContext;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
    if (!this.ext) return;
    for (let i = 0; i < SLOTS; i++) this.queries.push(gl.createQuery()!);
  }

  get supported(): boolean {
    return this.ext !== null;
  }

  begin(): void {
    if (!this.ext || this.pending === SLOTS) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.queries[(this.head + this.pending) % SLOTS]!);
    this.open = true;
  }

  end(): void {
    if (!this.ext || !this.open) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.open = false;
    this.pending++;
  }

  /** The frames still on their way will not be reported. */
  discard(): void {
    this.stale = this.pending;
  }

  /** Milliseconds of the oldest finished frame, or -1 when none is ready. */
  poll(): number {
    if (!this.ext || this.pending === 0) return -1;
    const query = this.queries[this.head]!;
    if (!this.gl.getQueryParameter(query, this.gl.QUERY_RESULT_AVAILABLE)) return -1;
    const disjoint = this.gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
    const nanos = this.gl.getQueryParameter(query, this.gl.QUERY_RESULT) as number;
    this.head = (this.head + 1) % SLOTS;
    this.pending--;
    if (this.stale > 0) {
      this.stale--;
      return -1;
    }
    return disjoint ? -1 : nanos / 1e6;
  }
}
