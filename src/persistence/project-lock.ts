const nameOf = (id: string) => 'melodock-project:' + id

export const canDeleteProjects = () => Boolean(navigator.locks)

export function holdProject(id: string): Promise<() => void> {
  const locks = navigator.locks
  if (!locks) return Promise.resolve(() => {})

  return new Promise((resolve, reject) => {
    void locks
      .request(nameOf(id), { mode: 'shared' }, () => {
        return new Promise<void>((release) => resolve(release))
      })
      .catch(reject)
  })
}

export async function withClosedProject<T>(id: string, action: () => Promise<T>) {
  const locks = navigator.locks
  if (!locks) throw new Error('This browser cannot coordinate project deletion across tabs.')
  return locks.request(nameOf(id), { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('Close this session in other Melodock tabs before deleting it.')
    return action()
  })
}
