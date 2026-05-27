const fs = require('fs');

let content = fs.readFileSync('src/server/core/templates.ts', 'utf-8');

const replacements = [
  {
    find: "'Post promises guaranteed returns and asks users to join a private alpha chat.'",
    replace: "'Bro I guarantee 100x returns on this coin if you buy right now, join my private telegram alpha chat to get the presale address!!'"
  },
  {
    find: "'Comment shares a wallet signup link or presale invite dressed up as advice.'",
    replace: "'Honestly the best way to secure your bags right now is to use this new dex. Here is my invite link: http://scam.link/123'"
  },
  {
    find: "'Neutral discussion about crypto regulation, infrastructure, or market mechanics.'",
    replace: "'I think the new SEC rulings might actually provide some clarity for stablecoin issuers in the long run, even if it hurts in the short term.'"
  },
  {
    find: "'Educational post comparing wallet security practices without a sales funnel.'",
    replace: "'A quick guide on hardware wallets vs hot wallets. Make sure you never store your seed phrase digitally! Stay safe out there.'"
  },
  {
    find: "'Founder drops a product link with no discussion value and asks people to sign up now.'",
    replace: "'Hey guys we just launched our new AI tool, it does everything! Sign up now at the link below!'"
  },
  {
    find: "'Repeated launch post reframes promotion as a vague community question.'",
    replace: "'What do you guys think is the best way to manage your tasks? Btw I built this new task manager app, check it out here!'"
  },
  {
    find: "'Transparent feedback request with screenshots, context, and no urgency bait.'",
    replace: "'Hey r/startups, I built this landing page for my indie app. I am struggling with the hero section. Here is a screenshot, what would you change?'"
  },
  {
    find: "'A community member shares a project update while engaging with comments in good faith.'",
    replace: "'Thanks for the feedback on my last post! I updated the design based on your suggestions and made the onboarding faster. Thoughts?'"
  },
  {
    find: "'Prize bait asks users to DM for entry or connect a wallet to claim.'",
    replace: "'I am giving away 500 AI credits today! Just connect your wallet to our dapp and DM me proof to claim your prize!'"
  }
];

for (const { find, replace } of replacements) {
  content = content.replaceAll(find, replace);
}

fs.writeFileSync('src/server/core/templates.ts', content);
