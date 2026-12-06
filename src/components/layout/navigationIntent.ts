import { createContext, useContext } from 'react'

export interface NavigationIntentValue {
  pendingPath: string | null
  markNavigating: (targetPath: string) => void
}

export const NavigationIntentContext = createContext<NavigationIntentValue>({
  pendingPath: null,
  markNavigating: () => {},
})

export function useNavigationIntent(): NavigationIntentValue {
  return useContext(NavigationIntentContext)
}
