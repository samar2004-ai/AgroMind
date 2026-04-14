# Modularization Guide for AgroMind Frontend

## Overview

This guide explains the modularization pattern used in AgroMind and how to apply it to other components.

---

## Pattern: Component → Module Folder

### Before (Monolithic)
```javascript
// Single 400+ line file with mixed concerns
Page.jsx
├── Constants (hardcoded data)
├── Helper functions
├── Sub-components (inline)
└── Main component logic
```

### After (Modular)
```
pages/PageName/
├── index.jsx           // Main component logic only
├── constants.js        // All static data
├── helpers.js          // Pure utility functions
├── SubComponent.jsx    // Reusable sub-components
└── SubComponent2.jsx   // Another sub-component
```

---

## Quick Reference: What Goes Where?

### `index.jsx` - Component Logic
✅ **Include:**
- React hooks (useState, useEffect, useCallback)
- Component state management
- Event handlers
- JSX rendering
- Imports from constants, helpers, sub-components

❌ **Don't Include:**
- Magic strings or numbers (use constants.js)
- Complex validation logic (use helpers.js)
- Sub-component definitions (use separate files)
- Hardcoded styling data

**Example:**
```javascript
import React, { useState } from 'react'
import { COLORS, SAMPLE_DATA } from './constants'
import { calculateScore } from './helpers'
import InfoCard from './InfoCard'

export default function MyPage() {
  const [data, setData] = useState(SAMPLE_DATA)
  
  const handleClick = (id) => {
    const score = calculateScore(data[id])
    setData(prev => ({ ...prev, score }))
  }
  
  return (
    <div>
      <h1>My Page</h1>
      <InfoCard item={data} onClick={handleClick} />
    </div>
  )
}
```

---

### `constants.js` - Static Data & Configuration

✅ **Include:**
- Arrays of options (cities, crops, soil types)
- Color palettes
- Default values
- Configuration objects
- Mapping tables
- Sample/mock data

❌ **Don't Include:**
- Function logic
- Component state
- Component definitions

**Example:**
```javascript
// Constants
export const LOCATIONS = ['Tunis', 'Sfax', 'Sousse']
export const SOIL_TYPES = ['Sableux', 'Argileux']

export const COLORS = {
  primary: '#4ade80',
  danger: '#f87171',
  warning: '#fbbf24',
}

export const SAMPLE_ZONES = [
  { id: 1, name: 'Zone A', status: 'optimal' },
  { id: 2, name: 'Zone B', status: 'warning' },
]

export const VALIDATION_RULES = {
  email: { minLength: 6, maxLength: 100 },
  phone: { pattern: /^\+216/ },
}
```

---

### `helpers.js` - Pure Utility Functions

✅ **Include:**
- Pure functions (same input = same output)
- Validation functions
- Calculation functions
- Data transformation functions
- Formatting functions
- String/number utilities

❌ **Don't Include:**
- React hooks
- Component definitions
- Side effects (API calls)
- State management

**Example:**
```javascript
// Pure utility functions - deterministic & testable

export const validateEmail = (email) => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return re.test(email) ? '' : 'Invalid email format'
}

export const calculateHealthScore = (metrics) => {
  const { temp, humidity, ph } = metrics
  return (temp * 0.4 + humidity * 0.3 + ph * 0.3)
}

export const formatCropThreshold = (thresholds) => {
  return Object.entries(thresholds).map(([key, value]) => ({
    label: formatLabel(key),
    value: value,
  }))
}

const formatLabel = (key) => {
  return key.replace(/([A-Z])/g, ' $1').trim()
}

export const groupBy = (array, key) => {
  return array.reduce((acc, obj) => {
    const group = obj[key]
    acc[group] = acc[group] || []
    acc[group].push(obj)
    return acc
  }, {})
}
```

---

### `SubComponent.jsx` - Reusable Components

✅ **Include:**
- Single responsibility
- Props for customization
- Styled JSX
- Optional internal state (controlled by parent)

❌ **Don't Include:**
- Multiple concerns
- Tightly coupled to parent data
- Hard-coded configuration

**Example:**
```javascript
// src/pages/AlertsRecommendations/RecCard.jsx
import { PRIORITY_STYLE } from './constants'
import { T } from '../../utils/helpers'

export default function RecCard({ rec }) {
  const s = PRIORITY_STYLE[rec.priority]

  return (
    <div style={{
      background: s.bg,
      border: `1px solid ${s.border}`,
      borderRadius: 14,
      padding: '20px 22px',
    }}>
      <div style={{ fontSize: 16, fontWeight: 700 }}>
        {rec.icon} {rec.title}
      </div>
      <p style={{ color: T.textSub }}>
        {rec.description}
      </p>
      {rec.action && (
        <button style={{ marginTop: 14 }}>
          ▶ {rec.action}
        </button>
      )}
    </div>
  )
}
```

---

## Real Example: Modularizing Alerts Component

### Step-by-Step Instructions

#### 1. Create the Folder Structure
```
src/pages/AlertsRecommendations/
├── index.jsx
├── constants.js
├── helpers.js
└── RecCard.jsx
```

#### 2. Extract Constants (`constants.js`)
```javascript
export const TYPE_STYLE = {
  danger:  { bg: '#ef444415', color: '#f87171', label: 'Critique' },
  warning: { bg: '#fbbf2412', color: '#fbbf24', label: 'Attention' },
  // ...
}

export const RECS = [
  { id: 1, priority: 'critique', title: '...', description: '...' },
  { id: 2, priority: 'attention', title: '...', description: '...' },
]
```

#### 3. Extract Helpers (`helpers.js`)
```javascript
export function pairAlertWithRecommendation(alert, recs) {
  const keywords = { 'irrigation': 'Water', 'temperature': 'Temp' }
  
  for (const [key, recType] of Object.entries(keywords)) {
    if (alert.message.includes(key)) {
      return recs.find(r => r.title.includes(recType))
    }
  }
  
  return recs[0] || null
}
```

#### 4. Extract Sub-Component (`RecCard.jsx`)
```javascript
import { PRIORITY_STYLE } from './constants'

export default function RecCard({ rec }) {
  const s = PRIORITY_STYLE[rec.priority]
  return (
    <div style={{ background: s.bg, ... }}>
      {/* Component JSX */}
    </div>
  )
}
```

#### 5. Update Main Component (`index.jsx`)
```javascript
import { useState } from 'react'
import { TYPE_STYLE, RECS } from './constants'
import { pairAlertWithRecommendation } from './helpers'
import RecCard from './RecCard'

export default function AlertsRecommendations() {
  // ... state & logic
  
  const recommendation = pairAlertWithRecommendation(alert, RECS)
  
  return (
    <div>
      {/* ... JSX using imported data */}
      <RecCard rec={recommendation} />
    </div>
  )
}
```

#### 6. Update Parent Component (if needed)
In `HomeScroll.jsx`:
```javascript
// Before:
import AlertsRecommendations from './AlertsRecommendations'

// After (still works - index.jsx is default):
import AlertsRecommendations from './AlertsRecommendations'
```

---

## Testing Your Modular Components

### Test Constants
```javascript
// alerts.constants.test.js
import { RECS, TYPE_STYLE } from './constants'

test('RECS should contain required fields', () => {
  RECS.forEach(rec => {
    expect(rec).toHaveProperty('id')
    expect(rec).toHaveProperty('priority')
    expect(rec).toHaveProperty('title')
  })
})
```

### Test Helpers
```javascript
// alerts.helpers.test.js
import { pairAlertWithRecommendation } from './helpers'

test('should pair irrigation alert to water rec', () => {
  const alert = { message: 'Low soil irrigation' }
  const rec = pairAlertWithRecommendation(alert, RECS)
  expect(rec.title).toContain('Irrigation')
})
```

### Test Sub-Components
```javascript
// RecCard.test.js
import { render } from '@testing-library/react'
import RecCard from './RecCard'

test('should display recommendation title', () => {
  const rec = { icon: '💧', title: 'Test Rec', description: 'Test' }
  const { getByText } = render(<RecCard rec={rec} />)
  expect(getByText('Test Rec')).toBeInTheDocument()
})
```

---

## Common Patterns

### Pattern 1: Data-Driven Lists
```javascript
// constants.js
export const ITEMS = [
  { id: 1, name: '...', value: 100 },
  { id: 2, name: '...', value: 200 },
]

// index.jsx
import { ITEMS } from './constants'

ITEMS.map(item => <Card key={item.id} item={item} />)
```

### Pattern 2: Shared Validation
```javascript
// helpers.js
export const validators = {
  email: (val) => /^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/.test(val),
  phone: (val) => /^\+216[0-9]{8}$/.test(val),
  minLength: (val, min) => val.length >= min,
}

// index.jsx
import { validators } from './helpers'

const error = validators.email(email) ? '' : 'Invalid email'
```

### Pattern 3: Theme/Color Management
```javascript
// constants.js
export const THEME = {
  light: { bg: '#fff', text: '#000' },
  dark: { bg: '#1a1a1a', text: '#fff' },
}

// Subcomponent.jsx
export default function Card({ theme = 'light' }) {
  const colors = THEME[theme]
  return <div style={{ background: colors.bg }}>...</div>
}
```

---

## Migration Checklist

When converting an existing page to modular structure:

- [ ] Create new folder: `src/pages/ComponentName/`
- [ ] Create `index.jsx` with main component
- [ ] Create `constants.js` and move all static data
- [ ] Create `helpers.js` and move pure functions
- [ ] Create `SubComponent.jsx` files for reusable parts
- [ ] Update all imports in `index.jsx`
- [ ] Remove old `ComponentName.jsx` file
- [ ] Test all functionality works identically
- [ ] Update parent component imports (if required)
- [ ] Run `npm run build` to verify no errors

---

## Benefits of This Pattern

| Benefit | How |
|---------|-----|
| **Testability** | helpers.js functions are pure and easy to unit test |
| **Reusability** | SubComponents can be imported in other pages |
| **Maintainability** | Changes to data don't require touching JSX |
| **Scalability** | Easy to add new features in separate files |
| **Readability** | Clear separation of concerns |
| **Performance** | Easier to memoize/optimize individual parts |

---

## Anti-Patterns to Avoid

❌ **Don't do this:**
```javascript
// ❌ Everything in one file
export default function MyPage() {
  const colors = { red: '#f00', blue: '#00f' } // Constants mixed in
  
  const validateEmail = (email) => { ... } // Helpers mixed in
  
  const CardComponent = () => { ... } // Sub-components mixed in
  
  // 500 lines of main component logic
}
```

✅ **Do this instead:**
```
// ✅ Organized folder structure
MyPage/
├── index.jsx (main logic only)
├── constants.js (all data)
├── helpers.js (utilities)
└── CardComponent.jsx (sub-component)
```

---

## Next Steps

1. Apply this pattern to remaining pages (Login, History, etc.)
2. Create shared components folder for cross-page reuse
3. Add unit tests for helpers.js files
4. Add TypeScript definitions (optional)
5. Create Storybook for component documentation (optional)

---

**Pattern Established:** April 14, 2026  
**Recommended for:** All new pages and components  
**Framework:** React 18+ with Hooks
