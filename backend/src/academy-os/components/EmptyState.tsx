import React from 'react'

export function EmptyState({ message }: { message: string }) {
  return <div className="aos-empty">{message}</div>
}