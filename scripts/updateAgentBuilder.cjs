const fs = require('fs');

let content = fs.readFileSync('src/server/core/agentBuilder.ts', 'utf-8');

// Replace example JSON output structure in createAgent from LLM
content = content.replace(
  /"examples": \{\s+"flag": \["example that should be flagged", "example that should be escalated"\],\s+"allow": \["edge case that should stay visible", "neutral example to ignore"\]\s+\},/g,
  `"examples": {\n    "flag": ["example that should be flagged", "example that should be escalated"],\n    "allow": ["edge case that should stay visible", "neutral example to ignore"]\n  },\n  "samples": {\n    "pass": "sample that should pass",\n    "fail": "sample that should fail"\n  },`
);

content = content.replace(
  /"examples": \{\s+"flag": \["example", "example"\],\s+"allow": \["example", "example"\]\s+\},/g,
  `"examples": {\n    "flag": ["example", "example"],\n    "allow": ["example", "example"]\n  },\n  "samples": {\n    "pass": "sample text",\n    "fail": "sample text"\n  },`
);

// Instruct LLM to output samples
content = content.replace(
  /- Include at least 2 flag examples and 2 allow examples./g,
  `- Include at least 2 flag examples and 2 allow examples.\n- Include one sample fail text and one sample pass text in the samples object.`
);

content = content.replace(
  /- Keep examples concise and operational./g,
  `- Keep examples concise and operational.\n- Provide realistic sample text for both pass and fail scenarios.`
);

// Update merge in generateConfig and refineConfig
content = content.replace(
  /examples: mergeExamples\(\{([\s\S]*?)\}\),/g,
  `examples: mergeExamples({$1}),\n      samples: parsed.samples?.pass && parsed.samples?.fail ? { pass: String(parsed.samples.pass), fail: String(parsed.samples.fail) } : { pass: 'sample pass', fail: 'sample fail' },`
);

fs.writeFileSync('src/server/core/agentBuilder.ts', content);
console.log('Done');
