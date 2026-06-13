## 2024-05-13 - [Extracting list items for memoization]
**Learning:** Large lists in React re-render completely when any state in the parent changes (like `loadingId`). Extracting list items to a separate component and using `React.memo` prevents unnecessary re-renders of the entire list when updating a single item's state.
**Action:** Always look for large lists rendered directly inside a map function, especially those with complex UI or local state changes in the parent component.
