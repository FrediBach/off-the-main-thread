/** Collects chunks of bytes and returns the lines that are complete. A chunk can end anywhere, even inside a letter. */
export class LineSplitter {
  private readonly decoder = new TextDecoder()
  private rest = ''

  push(chunk: Uint8Array): string[] {
    const lines = (this.rest + this.decoder.decode(chunk, { stream: true })).split('\n')
    this.rest = lines.pop()!
    return lines
  }

  /** Call this after the last chunk. */
  end(): string[] {
    const last = this.rest + this.decoder.decode()
    this.rest = ''
    return last ? [last] : []
  }
}
