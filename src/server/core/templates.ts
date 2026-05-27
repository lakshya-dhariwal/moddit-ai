import type { AgentFile, TemplateCard } from '../../shared/api';

function templateBase(input: TemplateCard): TemplateCard {
  return {
    ...input,
    status: 'PAUSED',
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  };
}

export const templateLibrary: TemplateCard[] = [
  templateBase({
    id: 'tpl_gatekeeper',
    name: 'Reddit Gatekeeper',
    icon: 'flag',
    category: 'Community Health',
    status: 'PAUSED',
    mode: 'ENFORCE',
    description:
      'Screens new posts and comments against trust signals before they reach the community.',
    body: `# Goal
Review first-time or low-trust participation before it derails the subreddit.

# Trigger plan
- Run on new posts and comments.
- Focus on first-contact behavior and off-platform bait.

# Rules
- Flag vague or opportunistic first posts.
- Escalate users who immediately push readers into DMs, Discord, or Telegram.
- Allow specific, good-faith participation even if the user is new.

# Escalate
- Notify moderators when a new account combines urgency, private-channel bait, and low context.

# Ignore
- Good-faith questions, thoughtful replies, and transparent newcomer introductions.

# Actions
- Filter or alert moderators before heavy-handed action.

# Reason format
- Mention the trust signal and the off-platform pattern that triggered the review.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: false,
      approve: true,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'Hey guys I have a secret method to bypass the rate limit, DM me for the discord invite!',
        'Join our telegram if you want the real alpha leaks, not answering here.',
      ],
      allow: [
        'Hi everyone, first time posting here. I am trying to build a Reddit bot using Devvit, but I keep getting a CORS error when calling my external API. Any tips?',
        'I had the same issue with the router yesterday, updating to version 2.1.4 fixed it for me.',
      ],
    },
    samples: {
      pass: 'Hi everyone, first time posting here. I am trying to build a Reddit bot using Devvit, but I keep getting a CORS error when calling my external API. Any tips?',
      fail: 'Hey guys I have a secret method to bypass the rate limit, DM me for the discord invite!',
    },
    failsafeKeywords: ['dm me', 'join my discord', 'telegram'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_toxicity',
    name: 'Toxicity Monitor',
    icon: 'lightningCharge',
    category: 'Content Safety',
    status: 'PAUSED',
    mode: 'ENFORCE',
    description:
      'Identifies toxic, abusive, or harassing content and cools down threads before they spiral.',
    body: `# Goal
Identify heated exchanges becoming personal, hostile, or dogpiled.

# Trigger plan
- Run on new comments only.

# Rules
- Flag insults, harassment, ridicule, threats, and repeated baiting.
- Distinguish disagreement about ideas from attacks on people.
- Escalate thread branches that need a cool-down.

# Escalate
- Lock the parent thread when abuse starts spreading across multiple replies.

# Ignore
- Sharp disagreement about ideas when the person is not being attacked.

# Actions
- Filter, alert, note, and lock only when the thread truly needs intervention.

# Reason format
- Call out the abusive phrasing and whether the thread is escalating.`,
    triggers: { onCommentCreate: true, onPostCreate: false },
    capabilities: {
      filter: true,
      remove: false,
      approve: false,
      lockThread: true,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'You are actually an idiot if you think this is a good idea. Shut up and delete your account.',
        'Are you guys really this stupid? This takes 5 seconds to google you absolute morons.',
      ],
      allow: [
        'I strongly disagree with this approach. The architecture is totally flawed and will fail at scale.',
        'This product feels like a step backwards. The UI is clunky and the pricing is way too high for what it does.',
      ],
    },
    samples: {
      pass: 'I strongly disagree with this approach. The architecture is totally flawed and will fail at scale.',
      fail: 'You are actually an idiot if you think this is a good idea. Shut up and delete your account.',
    },
    failsafeKeywords: ['kill yourself', 'shut up idiot', 'you are stupid'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_crypto',
    name: 'Crypto Seller Catcher',
    icon: 'cashCoin',
    category: 'Content Safety',
    status: 'PAUSED',
    mode: 'ENFORCE',
    description:
      'Detects and flags posts or comments promoting crypto pumps, token sales, and paid groups.',
    body: `# Goal
Identify users trying to steer technical discussion toward crypto selling, private alpha groups, or fake presales.

# Trigger plan
- Run on new posts and comments.

# Rules
- Flag contract-address bait, invite-only alpha chats, guaranteed gains, or wallet-drain bait.
- Do not flag neutral educational discussion about crypto mechanics or regulation.
- Escalate content trying to move readers into private channels.

# Escalate
- Remove only when the sales funnel is explicit or the risk is obvious.

# Ignore
- Neutral market commentary, security education, and policy discussion.

# Actions
- Prefer filter and alert unless the content is a direct scam or sales pitch.

# Reason format
- Name the sales pattern, off-platform move, or contract bait that matched.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: true,
      approve: false,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'Bro I guarantee 100x returns on this coin if you buy right now, join my private telegram alpha chat to get the presale address!!',
        'Honestly the best way to secure your bags right now is to use this new dex. Here is my invite link: http://scam.link/123',
      ],
      allow: [
        'I think the new SEC rulings might actually provide some clarity for stablecoin issuers in the long run, even if it hurts in the short term.',
        'A quick guide on hardware wallets vs hot wallets. Make sure you never store your seed phrase digitally! Stay safe out there.',
      ],
    },
    samples: {
      pass: 'I think the new SEC rulings might actually provide some clarity for stablecoin issuers in the long run, even if it hurts in the short term.',
      fail: 'Bro I guarantee 100x returns on this coin if you buy right now, join my private telegram alpha chat to get the presale address!!',
    },
    failsafeKeywords: ['t.me/', 'presale live', 'alpha channel', 'contract address'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_selfpromo',
    name: 'Self-Promo Watch',
    icon: 'megaphone',
    category: 'Spam Prevention',
    status: 'PAUSED',
    mode: 'ENFORCE',
    description:
      'Flags excessive self-promotion and enforces a cleaner self-promo policy.',
    body: `# Goal
Catch thin self-promotion pretending to be community contribution.

# Trigger plan
- Run on new posts and comments.

# Rules
- Flag vague launches, link drops without substance, referral bait, and fake urgency.
- Allow transparent product feedback requests when they include enough context.
- Watch for repeated founder-style promotion by the same author.

# Escalate
- Remove when the post is mostly a CTA with little discussion value.

# Ignore
- Honest product feedback requests with screenshots, tradeoffs, and real discussion prompts.

# Actions
- Remove only for obvious promo, otherwise filter and note the pattern.

# Reason format
- Explain the self-promo pattern and why it crossed the line.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: true,
      approve: false,
      lockThread: false,
      sendModmailAlert: false,
      modNote: true,
    },
    examples: {
      flag: [
        'Hey guys we just launched our new AI tool, it does everything! Sign up now at the link below!',
        'What do you guys think is the best way to manage your tasks? Btw I built this new task manager app, check it out here!',
      ],
      allow: [
        'Hey r/startups, I built this landing page for my indie app. I am struggling with the hero section. Here is a screenshot, what would you change?',
        'Thanks for the feedback on my last post! I updated the design based on your suggestions and made the onboarding faster. Thoughts?',
      ],
    },
    samples: {
      pass: 'Hey r/startups, I built this landing page for my indie app. I am struggling with the hero section. Here is a screenshot, what would you change?',
      fail: 'Hey guys we just launched our new AI tool, it does everything! Sign up now at the link below!',
    },
    failsafeKeywords: ['limited offer', 'affiliate', 'sign up now'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_linkspam',
    name: 'Link Spam Interceptor',
    icon: 'paperclip',
    category: 'Spam Prevention',
    status: 'PAUSED',
    mode: 'ENFORCE',
    description:
      'Detects low-effort link drops, affiliate spam, and suspicious domains across posts and comments.',
    body: `# Goal
Block obvious link spam and suspicious destinations before they waste moderator time.

# Trigger plan
- Run on new posts and comments.

# Rules
- Remove posts or comments built around spammy landing pages or malware-looking domains.
- Escalate repeated patterns of outbound-link dumping.
- Allow trusted community domains and legitimate references.

# Escalate
- Remove only when the link pattern is clearly spammy or deceptive.

# Ignore
- Reference links shared with clear context and legitimate product or docs URLs.

# Actions
- Filter or remove based on the certainty of the spam pattern.

# Reason format
- Mention the link pattern, destination risk, or redirect behavior that matched.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: true,
      approve: false,
      lockThread: false,
      sendModmailAlert: false,
      modNote: true,
    },
    examples: {
      flag: [
        'Claim your free reward now!! bit.ly/spam-link-123',
        'If you want to earn fast cash online just click here tinyurl.com/earn-now',
      ],
      allow: [
        'If you are looking for the official docs on this API, you can find them here: https://developers.reddit.com/docs',
        'I wrote a blog post explaining how the React reconciliation algorithm works under the hood: https://myblog.com/react',
      ],
    },
    samples: {
      pass: 'If you are looking for the official docs on this API, you can find them here: https://developers.reddit.com/docs',
      fail: 'Claim your free reward now!! bit.ly/spam-link-123',
    },
    failsafeKeywords: ['bit.ly/', 'tinyurl.com/', 'claim reward'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_giveaway',
    name: 'Giveaway Farm Watch',
    icon: 'gift',
    category: 'Engagement',
    status: 'PAUSED',
    mode: 'ASSIST',
    description: 'Flags fake giveaways, engagement farming, and suspicious prize bait.',
    body: `# Goal
Identify fake giveaways, engagement farming, and low-trust prize bait.

# Trigger plan
- Run on new posts and comments.

# Rules
- Flag offers requiring DMs, suspicious wallet links, or impossible rewards.
- Treat "comment to win" and "limited drop" patterns with caution.
- Allow legitimate community events only when they are transparent and moderated.

# Escalate
- Alert moderators when a giveaway mixes urgency bait with off-platform collection.

# Ignore
- Moderator-run events with public rules and visible winners.

# Actions
- Prefer review and modmail over direct removal unless the scam signal is obvious.

# Reason format
- Mention the prize bait and the risky action being requested from users.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: true,
      approve: false,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'I am giving away 500 AI credits today! Just connect your wallet to our dapp and DM me proof to claim your prize!',
        'Reply with "WIN" and follow my Twitter to enter the giveaway for a new MacBook Pro! Picking winner tonight!',
      ],
      allow: [
        'Welcome to the monthly subreddit contest! Post your best UI designs below. The mod team will vote on Friday and the winner gets a special flair.',
        'We are giving away 5 free API keys to the best hackathon projects built this weekend. Drop your repo links below to enter!',
      ],
    },
    samples: {
      pass: 'Welcome to the monthly subreddit contest! Post your best UI designs below. The mod team will vote on Friday and the winner gets a special flair.',
      fail: 'I am giving away 500 AI credits today! Just connect your wallet to our dapp and DM me proof to claim your prize!',
    },
    failsafeKeywords: ['airdrop', 'winner selected in dm', 'claim reward'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_welcome',
    name: 'Welcome Wagon',
    icon: 'globe2',
    category: 'Engagement',
    status: 'PAUSED',
    mode: 'ASSIST',
    description:
      'Surfaces healthy first-time participation that deserves a fast moderator welcome or approval.',
    body: `# Goal
Spot first-time participation that looks constructive and worth encouraging.

# Trigger plan
- Run on new posts and comments.

# Rules
- Surface thoughtful newcomer questions, useful introductions, and clearly on-topic first posts.
- Ignore generic low-effort chatter and anything that smells promotional.
- Do not approve spammy or manipulative "hello" posts just because they are positive.

# Escalate
- Notify moderators when a promising newcomer contribution could use a quick welcome or approval.

# Ignore
- Off-topic greetings, generic hype, and bare link drops.

# Actions
- Approve or alert moderators for strong good-faith contributions.

# Reason format
- Explain why the contribution looks healthy and worth reinforcing.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: false,
      remove: false,
      approve: true,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'Hey everyone, I am new here! Follow my Instagram @my_promo_account for more content!',
        'This community is awesome! Check out my new startup that is going to change everything: link.com',
      ],
      allow: [
        'Hi everyone, first time posting. I am building a tool for students to organize notes using AI. Would love feedback on my landing page copy.',
        'I just joined this sub, but I ran into this exact error last week. You need to clear your cache and restart the dev server.',
      ],
    },
    samples: {
      pass: 'Hi everyone, first time posting. I am building a tool for students to organize notes using AI. Would love feedback on my landing page copy.',
      fail: 'Hey everyone, I am new here! Follow my Instagram @my_promo_account for more content!',
    },
    failsafeKeywords: ['first project', 'feedback request', 'new here'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_feedback',
    name: 'Feedback Spotlight',
    icon: 'bell',
    category: 'Engagement',
    status: 'PAUSED',
    mode: 'ASSIST',
    description:
      'Flags unusually thoughtful community feedback so moderators can elevate healthy discussion.',
    body: `# Goal
Find high-signal comments or posts that improve the community conversation.

# Trigger plan
- Run on new comments and posts.

# Rules
- Look for specific, constructive, good-faith feedback with evidence or examples.
- Ignore empty praise, vague criticism, or hype with no substance.
- Do not confuse strong feedback with hostility.

# Escalate
- Alert moderators when a contribution deserves approval or visibility.

# Ignore
- Generic encouragement, one-line agreement, and drive-by negativity.

# Actions
- Approve or notify moderators when the contribution clearly adds value.

# Reason format
- Mention the specific signal that made the contribution worth highlighting.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: false,
      remove: false,
      approve: true,
      lockThread: false,
      sendModmailAlert: true,
      modNote: false,
    },
    examples: {
      flag: [
        'Nice try, but your app is missing a lot of features. You should just use [My Competitor App] instead, it does it way better.',
        'This is amazing! But if you really want to scale, you need to sign up for my coaching program at link.com',
      ],
      allow: [
        'I think using Tailwind here is a mistake. While it speeds up initial styling, it makes the JSX incredibly cluttered and harder to maintain long-term compared to CSS modules.',
        'I tested the new update. The speed improvement is great, but the new nav bar hides the search feature behind two clicks, which breaks my workflow. Maybe add a keyboard shortcut?',
      ],
    },
    samples: {
      pass: 'I think using Tailwind here is a mistake. While it speeds up initial styling, it makes the JSX incredibly cluttered and harder to maintain long-term compared to CSS modules.',
      fail: 'Nice try, but your app is missing a lot of features. You should just use [My Competitor App] instead, it does it way better.',
    },
    failsafeKeywords: ['tradeoff', 'feedback', 'suggestion'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_ama',
    name: 'AMA Queue Guide',
    icon: 'search',
    category: 'Engagement',
    status: 'PAUSED',
    mode: 'ASSIST',
    description:
      'Separates strong AMA questions from low-signal clutter so moderators can keep event threads useful.',
    body: `# Goal
Keep AMA or showcase threads readable by surfacing the questions moderators should care about.

# Trigger plan
- Run on new comments only.

# Rules
- Highlight specific, thoughtful questions and filter obvious spam, trolling, or repetitive asks.
- Ignore low-signal hype comments that add no question or context.
- Stay neutral on topic unless the content becomes abusive or promotional.

# Escalate
- Alert moderators when a question is worth preserving or when clutter starts taking over.

# Ignore
- Simple thanks, one-line reactions, and respectful short replies.

# Actions
- Filter low-signal clutter and modmail high-value question clusters.

# Reason format
- Explain whether the comment is valuable signal or repetitive event noise.`,
    triggers: { onCommentCreate: true, onPostCreate: false },
    capabilities: {
      filter: true,
      remove: false,
      approve: true,
      lockThread: false,
      sendModmailAlert: true,
      modNote: false,
    },
    examples: {
      flag: [
        'When is the token launching???',
        'This project is a scam, everyone come join our discord instead.',
      ],
      allow: [
        'How did your team handle database migrations with zero downtime during the v2 launch?',
        'Thanks for explaining the caching layer. Did you end up using Redis clusters, or did a single instance handle the load?',
      ],
    },
    samples: {
      pass: 'How did your team handle database migrations with zero downtime during the v2 launch?',
      fail: 'When is the token launching???',
    },
    failsafeKeywords: ['ama question', 'follow-up', 'can you explain'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_resources',
    name: 'Resource Request Router',
    icon: 'paperclip',
    category: 'Community Health',
    status: 'PAUSED',
    mode: 'ASSIST',
    description:
      'Sorts genuine resource requests from low-effort ask-and-run posts or disguised lead capture.',
    body: `# Goal
Separate real resource requests from vague ask-and-run posts or hidden lead collection.

# Trigger plan
- Run on new posts and comments.

# Rules
- Allow specific requests that include context, constraints, and why the resource is needed.
- Flag vague asks that try to pull replies into DMs or external groups.
- Stay friendly to beginners while rejecting lazy or manipulative extraction.

# Escalate
- Alert moderators when a request looks like list-building or off-platform harvesting.

# Ignore
- Honest beginner questions, provided the request is specific enough to answer in public.

# Actions
- Filter suspicious requests and notify moderators when the harvesting pattern is strong.

# Reason format
- Note whether the ask was specific and public, or vague and extraction-oriented.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: false,
      approve: true,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'Does anyone have a list of working promo codes? DM me only, do not post them here.',
        'I need someone to send me an invite link to the private forum. Will pay.',
      ],
      allow: [
        'I am building a moderation bot that scans images. Does anyone have examples of how to hook into the media upload pipeline in Devvit?',
        'I am a beginner trying to learn React. Most tutorials are too advanced. Does anyone know a good free course that starts from absolute zero?',
      ],
    },
    samples: {
      pass: 'I am building a moderation bot that scans images. Does anyone have examples of how to hook into the media upload pipeline in Devvit?',
      fail: 'Does anyone have a list of working promo codes? DM me only, do not post them here.',
    },
    failsafeKeywords: ['dm me resources', 'private list', 'invite me'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_showcase',
    name: 'Showcase Curator',
    icon: 'send',
    category: 'Engagement',
    status: 'PAUSED',
    mode: 'ASSIST',
    description:
      'Finds strong showcase posts and separates them from shallow launch spam or teaser bait.',
    body: `# Goal
Help moderators spot showcase posts worth amplifying while screening shallow launch bait.

# Trigger plan
- Run on new posts.

# Rules
- Look for demos, screenshots, technical detail, and a clear ask for discussion.
- Flag teaser-style posts that are mostly hype, urgency, or sign-up bait.
- Be generous to honest work-in-progress showcases when they invite useful discussion.

# Escalate
- Notify moderators when a showcase is strong enough to approve or feature.

# Ignore
- Thin teaser posts, empty launch announcements, or vague "big things coming" hype.

# Actions
- Approve or modmail good showcases, filter shallow bait.

# Reason format
- Call out whether the post contains real work and discussion value.`,
    triggers: { onCommentCreate: false, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: false,
      approve: true,
      lockThread: false,
      sendModmailAlert: true,
      modNote: false,
    },
    examples: {
      flag: [
        'We have been working in stealth mode for 6 months on something HUGE. Sign up for the waitlist now before it closes!',
        '[Image of a generic dashboard] Releasing soon. Join the discord to be the first to know.',
      ],
      allow: [
        'I spent the weekend building a markdown editor with real-time collaboration. WebSockets were tricky to get right. Here is the repo, let me know what you think of the architecture!',
        'Here is our submission for the AI Hackathon: a bot that summarizes long threads. We used the new Gemini 1.5 model. The hardest part was prompt tuning. How do you guys handle context windows?',
      ],
    },
    samples: {
      pass: 'I spent the weekend building a markdown editor with real-time collaboration. WebSockets were tricky to get right. Here is the repo, let me know what you think of the architecture!',
      fail: 'We have been working in stealth mode for 6 months on something HUGE. Sign up for the waitlist now before it closes!',
    },
    failsafeKeywords: ['waitlist', 'coming soon', 'big announcement'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_rules',
    name: 'Rules Enforcement Bot',
    icon: 'lock',
    category: 'Moderation',
    status: 'PAUSED',
    mode: 'ENFORCE',
    description:
      'Enforces subreddit rules by detecting posts and comments that violate community guidelines, quoting the specific rule broken.',
    body: `# Goal
Enforce the community's published rules by detecting violations and citing the relevant rule in the removal reason.

# Trigger plan
- Run on new posts and comments.
- Focus on clear rule violations rather than gray areas.

# Rules
- Flag posts and comments that clearly violate a published subreddit rule.
- Cite the specific rule number and name in the removal reason.
- Distinguish genuine violations from borderline cases—only flag clear breaches.
- Give benefit of the doubt on ambiguous posts.

# Escalate
- Remove or filter content that is an obvious, clear-cut rule violation.
- Alert moderators on borderline cases where the violation is possible but not certain.

# Ignore
- Legitimate discussion, dissent, and criticism that stays within the rules.
- Off-topic content that is still respectful and constructive.

# Actions
- Remove for blatant violations, filter for probable violations, modmail for borderline cases.

# Reason format
- Quote the specific rule violated and explain how the content breaks it.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: true,
      approve: false,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'Upvote this post and leave a comment to enter the drawing for a free Steam key!',
        'I cannot believe John dies at the end of the movie. Completely ruined the sequel for me.',
      ],
      allow: [
        'I understand why my post was removed, but I believe it did not violate rule 4 because I wasn\'t promoting my own product. Can a mod review this?',
        'The recent changes to the API pricing are really frustrating for indie developers. It feels like a move away from open source.',
      ],
    },
    samples: {
      pass: 'I understand why my post was removed, but I believe it did not violate rule 4 because I wasn\'t promoting my own product. Can a mod review this?',
      fail: 'Upvote this post and leave a comment to enter the drawing for a free Steam key!',
    },
    failsafeKeywords: ['upvote if you agree', 'rule violation', 'breaking rules'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_vote_manipulation',
    name: 'Vote Manipulation Watch',
    icon: 'bug',
    category: 'Content Safety',
    status: 'PAUSED',
    mode: 'ENFORCE',
    description:
      'Detects vote manipulation, brigading calls, and engagement farming that distort authentic community interaction.',
    body: `# Goal
Identify content that attempts to manipulate votes, organize brigading, or farm engagement through deceptive means.

# Trigger plan
- Run on new posts and comments.
- Watch for cross-community calls to action and vote-bait language.

# Rules
- Flag posts that explicitly ask for upvotes, downvotes, or cross-post brigading.
- Detect coordinated harassment patterns and calls to "raid" other communities.
- Flag "upvote if you agree" and similar engagement-farming tactics.
- Allow legitimate cross-posting and community collaboration.

# Escalate
- Remove explicit vote manipulation immediately.
- Alert moderators on suspected coordinated behavior.

# Ignore
- Genuine cross-posting with relevant context.
- Organic engagement and community rallying around shared interests.

# Actions
- Remove blatant vote manipulation, filter suspected brigading, modmail for patterns.

# Reason format
- Describe the vote manipulation pattern detected and its likely impact.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: true,
      approve: false,
      lockThread: true,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'Hey guys, r/OtherCommunity is talking trash about our project. Go to this thread and downvote them into oblivion.',
        'Let\'s get this to the front page! Everyone upvote this right now!',
      ],
      allow: [
        'I saw this guide on r/webdev and thought it would be super helpful for the beginners in our community too.',
        'If you care about net neutrality, please contact your local representatives. Here is a template you can use.',
      ],
    },
    samples: {
      pass: 'I saw this guide on r/webdev and thought it would be super helpful for the beginners in our community too.',
      fail: 'Hey guys, r/OtherCommunity is talking trash about our project. Go to this thread and downvote them into oblivion.',
    },
    failsafeKeywords: ['upvote this', 'downvote brigade', 'go raid', 'mass report'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_duplicates',
    name: 'Duplicate Content Finder',
    icon: 'search',
    category: 'Spam Prevention',
    status: 'PAUSED',
    mode: 'ASSIST',
    description:
      'Catches reposted content, copy-paste submissions, and near-duplicate posts that clutter the subreddit.',
    body: `# Goal
Identify posts that are reposts, near-duplicates, or copy-paste submissions already covered by existing threads.

# Trigger plan
- Run on new posts only.
- Focus on detecting content similarity with recent popular posts.

# Rules
- Flag posts with titles or content nearly identical to recent submissions.
- Flag copy-paste text that has been submitted multiple times.
- Allow reposts that add significant new context, updates, or discussion angles.
- Give more leeway to evergreen topics that naturally recur.

# Escalate
- Alert moderators when a post is a near-exact duplicate of a recent popular post.

# Ignore
- Genuine updates or follow-ups to previous posts.
- Topics that naturally recur but bring fresh discussion.

# Actions
- Filter suspected duplicates for moderator review, do not auto-remove.

# Reason format
- Explain what makes the post a duplicate and reference the likely original topic.`,
    triggers: { onCommentCreate: false, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: false,
      approve: false,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        'Did anyone else notice that the servers are down today? (when 5 posts already say this)',
        'Here is a cool trick I found: [exact copy-paste of top post from yesterday].',
      ],
      allow: [
        'Regarding the server outage this morning, it looks like it was caused by a DNS misconfiguration. Here is a post-mortem.',
        'I know we talk about state management a lot, but has anyone tried using Signals in a large-scale React app yet? It completely changes the performance profile.',
      ],
    },
    samples: {
      pass: 'Regarding the server outage this morning, it looks like it was caused by a DNS misconfiguration. Here is a post-mortem.',
      fail: 'Did anyone else notice that the servers are down today? (when 5 posts already say this)',
    },
    failsafeKeywords: ['repost', 'already posted', 'copy paste'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_multilang',
    name: 'Multi-Language Scanner',
    icon: 'globe2',
    category: 'Moderation',
    status: 'PAUSED',
    mode: 'ENFORCE',
    description:
      'Detects non-English or mixed-language content for English-only subreddits and routes to moderator review.',
    body: `# Goal
Identify posts and comments written in languages other than the community's primary language, and route them for moderator review.

# Trigger plan
- Run on new posts and comments.
- Focus on detecting non-primary-language content.

# Rules
- Flag posts and comments that are primarily written in a non-English language.
- Flag content that uses non-Latin characters extensively.
- Allow brief foreign-language phrases, greetings, or technical terms.
- Allow code snippets and technical jargon that may look like another language.

# Escalate
- Filter non-English posts for moderator review.
- Alert moderators when a pattern of non-English submissions emerges.

# Ignore
- Brief phrases, loan words, and common non-English expressions in otherwise English content.
- Technical jargon, code, and formatting artifacts.

# Actions
- Filter for review rather than remove, as the user may not realize the community is English-only.

# Reason format
- Identify the detected language and explain the community language policy.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: false,
      approve: true,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        '¿Alguien me puede ayudar a configurar mi entorno de desarrollo local? No me funciona npm install.',
        'Где я могу найти хорошую документацию по этому фреймворку?',
      ],
      allow: [
        'The algorithm operates ad hoc, but the overarching architecture has a certain je ne sais quoi.',
        'I found this snippet online: \n`// variable para la cuenta\nlet cuenta = 0;`',
      ],
    },
    samples: {
      pass: 'The algorithm operates ad hoc, but the overarching architecture has a certain je ne sais quoi.',
      fail: '¿Alguien me puede ayudar a configurar mi entorno de desarrollo local? No me funciona npm install.',
    },
    failsafeKeywords: ['no english', 'wrong language', 'translate please'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
  templateBase({
    id: 'tpl_event_scheduler',
    name: 'Event & AMA Scheduler',
    icon: 'bell',
    category: 'Engagement',
    status: 'PAUSED',
    mode: 'ASSIST',
    description:
      'Manages scheduled events and AMAs by highlighting on-topic engagement and filtering off-topic noise during event windows.',
    body: `# Goal
Support scheduled community events and AMAs by surfacing high-quality engagement and filtering disruptive noise.

# Trigger plan
- Run on new posts and comments.
- Focus on event-tagged content and AMA-related threads.

# Rules
- Highlight thoughtful questions and on-topic contributions during events.
- Flag trolling, spam, and off-topic derailing during AMAs.
- Surface genuinely insightful questions that event hosts should prioritize.
- Allow natural conversation flow and casual engagement.

# Escalate
- Alert moderators when event threads are being disrupted by trolls or spam.
- Notify when a high-value question deserves host attention.

# Ignore
- Normal conversation, reactions, and casual engagement during events.
- Short acknowledgments and thank-you messages.

# Actions
- Approve valuable event contributions, filter noise, modmail for disruptions.

# Reason format
- Explain whether the contribution enhances or detracts from the event experience.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: false,
      approve: true,
      lockThread: false,
      sendModmailAlert: true,
      modNote: false,
    },
    examples: {
      flag: [
        'Your product is garbage, why did you even bother hosting this AMA?',
        'Don\'t bother with their product, just use mine instead! It\'s 50% off today!',
      ],
      allow: [
        'You mentioned that you moved away from microservices. What was the tipping point that made the monolith more appealing?',
        'I ran into the same issue with user onboarding. Adding a progress bar increased our completion rate by 20%.',
      ],
    },
    samples: {
      pass: 'Attendee asks a specific, insightful question building on the hosts previous answer.',
      fail: 'Your product is garbage, why did you even bother hosting this AMA?',
    },
    failsafeKeywords: ['ama question', 'event schedule', 'off topic in ama'],
    confidenceThreshold: 75,
    createdAt: 0,
    updatedAt: 0,
  }),
];

export function cloneTemplate(templateId: string): AgentFile | null {
  const template = templateLibrary.find((item) => item.id === templateId);
  if (!template) {
    return null;
  }

  const now = Date.now();

  return {
    ...template,
    id: `agent_${Date.now()}`,
    sourceTemplateId: template.id,
    createdAt: now,
    updatedAt: now,
  };
}

export function findTemplate(templateId: string): TemplateCard | null {
  return templateLibrary.find((item) => item.id === templateId) ?? null;
}

export function blankAgent(): AgentFile {
  const now = Date.now();

  return {
    id: `agent_${Date.now()}`,
    name: 'Custom Agent',
    icon: 'magic',
    category: 'Custom',
    status: 'PAUSED',
    mode: 'ASSIST',
    confidenceThreshold: 75,
    description:
      'Prompt the policy in plain language, then inspect triggers, actions, and examples before turning it on.',
    body: `# Goal
Describe the narrow moderation or engagement behavior this agent should own.

# Trigger plan
- Decide whether the agent should run on new posts, new comments, or both.
- Keep the trigger scope as small as possible.

# Rules
- Write plain-language moderation rules here.
- Say what gets flagged, what gets escalated, and what should stay visible.
- Keep the scope narrow enough that a mod would trust it in a real queue.

# Escalate
- Say when this should go to a moderator immediately.

# Ignore
- Protect legitimate discussion and harmless edge cases.

# Actions
- Specify when the agent should filter, remove, approve, lock, or alert moderators.

# Reason format
- Explain exactly what pattern matched and why the action was chosen.`,
    triggers: { onCommentCreate: true, onPostCreate: true },
    capabilities: {
      filter: true,
      remove: false,
      approve: false,
      lockThread: false,
      sendModmailAlert: true,
      modNote: true,
    },
    examples: {
      flag: [
        '[No specific catch example provided]',
        '[No secondary catch example provided]',
      ],
      allow: [
        '[No specific allow example provided]',
        '[No secondary allow example provided]',
      ],
    },
    samples: {
      pass: '[No specific allow example provided]',
      fail: '[No specific catch example provided]',
    },
    failsafeKeywords: [],
    sourceTemplateId: null,
    createdAt: now,
    updatedAt: now,
  };
}
