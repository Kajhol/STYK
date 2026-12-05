import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom nie implementuje przewijania okna (AppShell przewija na górę po zmianie ekranu).
window.scrollTo = () => {}

afterEach(() => cleanup())
