import { createContext, useContext } from 'react'

export interface NavigationIntentValue {
  pendingPath: string | null
  markNavigating: (targetPath: string) => void
  scopePath: (targetPath: string) => string
}

export const NavigationIntentContext = createContext<NavigationIntentValue>({
  pendingPath: null,
  markNavigating: () => {},
  scopePath: (targetPath) => targetPath,
})

export function useNavigationIntent(): NavigationIntentValue {
  return useContext(NavigationIntentContext)
}
