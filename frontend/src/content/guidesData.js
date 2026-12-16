export const GUIDES = [
  {
    id: "getting-started-with-india-company-master",
    title: "Getting Started with India Company Master Data (MCA) Lookup API: Free & Keyless Integration",
    summary: "A practical guide to integrating the keyless India Company Master Data (MCA) Lookup API REST API in Node.js, Python, and frontend applications with zero authentication overhead.",
    readTime: "4 min read",
    category: "Quickstart & Integration",
    date: "Sep 2026",
    keywords: ["india-company-master tutorial", "free api integration", "keyless rest api india", "india-company-master quickstart"],
    sections: [
      {
        heading: "Architecture & Philosophy",
        content: "The India Company Master Data (MCA) Lookup API is engineered as a zero-friction, keyless public service. No API tokens, signups, or rate-limited client headers are required for standard query volumes."
      },
      {
        heading: "cURL Quickstart",
        code: 'curl "https://india-company-master.vercel.app/v1/search?q=test"'
      },
      {
        heading: "Fetch in JavaScript / TypeScript",
        code: "const res = await fetch('https://india-company-master.vercel.app/v1/search?q=test');\nconst { success, data } = await res.json();\nconsole.log(data);"
      }
    ]
  },
  {
    id: "data-dictionary-and-schemas",
    title: "India Company Master Data (MCA) Lookup API Data Dictionary, Field Types, and Query Standards",
    summary: "Complete schema breakdown of primary identifiers, attributes, and response structures returned by the service.",
    readTime: "5 min read",
    category: "Architecture & Standards",
    date: "Sep 2026",
    keywords: ["india-company-master data dictionary", "india-company-master json schema", "india-company-master field types"],
    sections: [
      {
        heading: "Core Object Schema",
        content: "Every resource entity adheres to a strict canonical structure with normalized strings, null-safe numbers, and ISO timestamps where applicable."
      },
      {
        heading: "Error Handling & Status Codes",
        content: "All non-200 responses return structured JSON: { success: false, error: 'Reason for failure' }. Missing required parameters return 400."
      }
    ]
  },
  {
    id: "production-best-practices",
    title: "Production Best Practices: Caching, Fallbacks, and Client Reliability",
    summary: "Strategies for high-throughput consumption of India Company Master Data (MCA) Lookup API including HTTP stale-while-revalidate and in-memory memoization.",
    readTime: "6 min read",
    category: "Engineering & Performance",
    date: "Sep 2026",
    keywords: ["caching rest api", "india-company-master performance", "resilient client integration"],
    sections: [
      {
        heading: "Edge Caching & Headers",
        content: "Responses include public Cache-Control headers allowing reverse proxies, CDNs, and browser caches to reduce round-trips for read-heavy operations."
      },
      {
        heading: "Client-Side In-Memory Cache Pattern",
        code: "const cache = new Map();\nasync function fetchCached(query) {\n  if (cache.has(query)) return cache.get(query);\n  const res = await fetch('https://india-company-master.vercel.app/v1/search?q=' + encodeURIComponent(query));\n  const json = await res.json();\n  cache.set(query, json);\n  return json;\n}"
      }
    ]
  }
];
