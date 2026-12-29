/** Reserve a core when possible and never create an idle worker. */
export function poolSize(jobs: number, cores: number) {
  return Math.min(jobs, Math.max(1, (cores || 4) - 1))
}
