"use client";
// PROTOTYPE (spike branch, never merged).
import { useState } from "react";
import type { SpikeProcess } from "@/lib/spike-processes";

export function ProcessFilter({ processes }: { processes: SpikeProcess[] }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = processes.filter((p) =>
    [p.entity, p.department, p.city, p.method].some((field) => field?.toLowerCase().includes(needle)),
  );

  return (
    <>
      <input
        aria-label="Filter"
        placeholder="Filter (browser only)"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <p>
        {visible.length} / {processes.length}
      </p>
      <table>
        <thead>
          <tr>
            <th>id</th>
            <th>entity</th>
            <th>department</th>
            <th>city</th>
            <th>method</th>
            <th>base price</th>
            <th>deadline</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((p) => (
            <tr key={p.id}>
              <td>{p.id}</td>
              <td>{p.entity}</td>
              <td>{p.department}</td>
              <td>{p.city}</td>
              <td>{p.method}</td>
              <td>{p.basePrice}</td>
              <td>{p.deadline}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
