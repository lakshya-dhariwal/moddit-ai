const fs = require('fs');

let content = fs.readFileSync('src/server/core/templates.ts', 'utf-8');

// The regex will find `examples: { ... },` and add `samples: { pass: 'A sample that should pass.', fail: 'A sample that should be flagged.' },` after it.

content = content.replace(/examples: \{\s+flag: \[(.*?)\]\,\s+allow: \[(.*?)\]\,\s+\},/gs, (match, flagContent, allowContent) => {
    // Extract the first string from flagContent and allowContent for the pass/fail samples
    const failMatches = flagContent.match(/'(.*?)'/g);
    const passMatches = allowContent.match(/'(.*?)'/g);
    
    let failSample = "A sample that should be flagged.";
    let passSample = "A sample that should pass.";
    
    if (failMatches && failMatches.length > 0) {
        failSample = failMatches[0].replace(/'/g, '');
    }
    
    if (passMatches && passMatches.length > 0) {
        passSample = passMatches[0].replace(/'/g, '');
    }
    
    return `${match}\n    samples: {\n      pass: '${passSample}',\n      fail: '${failSample}',\n    },`;
});

fs.writeFileSync('src/server/core/templates.ts', content);
console.log('Done modifying templates.ts');
