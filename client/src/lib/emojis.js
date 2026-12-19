// Emoji catalogue for the chat emoji picker. Each entry is [emoji, search keywords].
// Keywords are plain English words so the picker search works without a big dependency.
export const EMOJI_CATEGORIES = [
  {
    id: 'smileys',
    label: 'Smileys',
    icon: '😀',
    emojis: [
      ['😀', 'grinning smile happy face'], ['😃', 'smiley happy joy'], ['😄', 'smile happy laugh'],
      ['😁', 'grin beaming teeth'], ['😆', 'laughing squint lol haha'], ['😅', 'sweat smile phew'],
      ['🤣', 'rofl rolling laughing lol'], ['😂', 'joy tears laugh lol'], ['🙂', 'slight smile'],
      ['🙃', 'upside down smile sarcasm'], ['😉', 'wink'], ['😊', 'blush smile happy'],
      ['😇', 'innocent angel halo'], ['🥰', 'love hearts smile adore'], ['😍', 'heart eyes love'],
      ['🤩', 'star struck wow excited'], ['😘', 'kiss heart blow'], ['😗', 'kiss'],
      ['😚', 'kissing closed eyes'], ['😙', 'kissing smile'], ['🥲', 'happy tear grateful'],
      ['😋', 'yum delicious tongue'], ['😛', 'tongue out playful'], ['😜', 'wink tongue crazy'],
      ['🤪', 'zany crazy goofy'], ['😝', 'squint tongue'], ['🤑', 'money mouth rich'],
      ['🤗', 'hug hugging'], ['🤭', 'hand over mouth giggle oops'], ['🤫', 'shush quiet secret'],
      ['🤔', 'thinking hmm'], ['🫡', 'salute yes sir'], ['🤐', 'zipper mouth mute'],
      ['🤨', 'raised eyebrow suspicious'], ['😐', 'neutral meh'], ['😑', 'expressionless'],
      ['😶', 'no mouth speechless'], ['😏', 'smirk'], ['😒', 'unamused annoyed'],
      ['🙄', 'eye roll whatever'], ['😬', 'grimace awkward'], ['🤥', 'lying pinocchio'],
      ['😌', 'relieved calm'], ['😔', 'pensive sad'], ['😪', 'sleepy'], ['🤤', 'drool'],
      ['😴', 'sleeping zzz tired'], ['😷', 'mask sick'], ['🤒', 'thermometer sick fever'],
      ['🤕', 'bandage hurt'], ['🤢', 'nauseated sick gross'], ['🤮', 'vomit throwing up'],
      ['🤧', 'sneeze tissue'], ['🥵', 'hot sweating'], ['🥶', 'cold freezing'],
      ['🥴', 'woozy drunk dizzy'], ['😵', 'dizzy dead'], ['🤯', 'mind blown exploding head'],
      ['🤠', 'cowboy hat'], ['🥳', 'party partying celebrate'], ['🥸', 'disguise glasses'],
      ['😎', 'cool sunglasses'], ['🤓', 'nerd glasses'], ['🧐', 'monocle inspect'],
      ['😕', 'confused'], ['😟', 'worried'], ['🙁', 'slight frown sad'], ['☹️', 'frown sad'],
      ['😮', 'open mouth surprised wow'], ['😯', 'hushed'], ['😲', 'astonished shocked'],
      ['😳', 'flushed embarrassed'], ['🥺', 'pleading puppy eyes please'], ['🥹', 'holding back tears'],
      ['😦', 'frowning open mouth'], ['😧', 'anguished'], ['😨', 'fearful scared'],
      ['😰', 'anxious sweat'], ['😥', 'sad relieved'], ['😢', 'cry sad tear'],
      ['😭', 'sob crying loudly'], ['😱', 'scream fear shock'], ['😖', 'confounded'],
      ['😣', 'persevere'], ['😞', 'disappointed sad'], ['😓', 'downcast sweat'],
      ['😩', 'weary tired'], ['😫', 'tired fed up'], ['🥱', 'yawn bored'],
      ['😤', 'triumph huff'], ['😡', 'angry mad rage'], ['😠', 'angry'], ['🤬', 'cursing swearing'],
      ['😈', 'smiling devil'], ['👿', 'angry devil'], ['💀', 'skull dead'], ['☠️', 'skull crossbones poison'],
      ['🤡', 'clown'], ['👻', 'ghost boo'], ['👽', 'alien'], ['🤖', 'robot bot'], ['💩', 'poop']
    ]
  },
  {
    id: 'gestures',
    label: 'People',
    icon: '👋',
    emojis: [
      ['👋', 'wave hello hi bye'], ['🤚', 'raised hand'], ['🖐️', 'hand fingers'],
      ['✋', 'hand stop high five'], ['🖖', 'vulcan spock'], ['👌', 'ok perfect'],
      ['🤌', 'pinched fingers italian'], ['🤏', 'pinch small'], ['✌️', 'peace victory'],
      ['🤞', 'fingers crossed luck'], ['🤟', 'love you'], ['🤘', 'rock on horns'],
      ['🤙', 'call me shaka'], ['👈', 'point left'], ['👉', 'point right'], ['👆', 'point up'],
      ['👇', 'point down'], ['☝️', 'point up one'], ['👍', 'thumbs up like yes ok'],
      ['👎', 'thumbs down dislike no'], ['✊', 'fist raised'], ['👊', 'fist bump punch'],
      ['🤛', 'fist left'], ['🤜', 'fist right'], ['👏', 'clap applause bravo'],
      ['🙌', 'raise hands hooray celebrate'], ['🫶', 'heart hands love'], ['👐', 'open hands'],
      ['🤲', 'palms up'], ['🤝', 'handshake deal'], ['🙏', 'pray thanks please'],
      ['✍️', 'writing'], ['💅', 'nail polish'], ['🤳', 'selfie'], ['💪', 'muscle strong flex'],
      ['🫰', 'finger heart'], ['🧠', 'brain smart'], ['👀', 'eyes look watching'],
      ['👑', 'crown king queen'], ['💃', 'dance dancing'], ['🕺', 'dance man'], ['🥳', 'party celebrate']
    ]
  },
  {
    id: 'hearts',
    label: 'Hearts',
    icon: '❤️',
    emojis: [
      ['❤️', 'red heart love'], ['🧡', 'orange heart'], ['💛', 'yellow heart'], ['💚', 'green heart'],
      ['💙', 'blue heart'], ['💜', 'purple heart'], ['🖤', 'black heart'], ['🤍', 'white heart'],
      ['🤎', 'brown heart'], ['💔', 'broken heart'], ['❣️', 'heart exclamation'],
      ['💕', 'two hearts love'], ['💞', 'revolving hearts'], ['💓', 'beating heart'],
      ['💗', 'growing heart'], ['💖', 'sparkling heart'], ['💘', 'heart arrow cupid'],
      ['💝', 'heart gift'], ['💟', 'heart decoration'], ['💯', '100 hundred perfect'],
      ['🔥', 'fire lit hot'], ['✨', 'sparkles shine'], ['⭐', 'star'], ['🌟', 'glowing star'],
      ['💫', 'dizzy star'], ['💥', 'boom collision'], ['💦', 'sweat drops'], ['💨', 'dash wind'],
      ['🎉', 'party popper celebrate'], ['🎊', 'confetti celebrate']
    ]
  },
  {
    id: 'animals',
    label: 'Animals',
    icon: '🐶',
    emojis: [
      ['🐶', 'dog puppy'], ['🐱', 'cat kitten'], ['🐭', 'mouse'], ['🐹', 'hamster'],
      ['🐰', 'rabbit bunny'], ['🦊', 'fox'], ['🐻', 'bear'], ['🐼', 'panda'],
      ['🐨', 'koala'], ['🐯', 'tiger'], ['🦁', 'lion'], ['🐮', 'cow'],
      ['🐷', 'pig'], ['🐸', 'frog'], ['🐵', 'monkey'], ['🙈', 'see no evil monkey'],
      ['🙉', 'hear no evil monkey'], ['🙊', 'speak no evil monkey'], ['🐔', 'chicken'], ['🐧', 'penguin'],
      ['🐦', 'bird'], ['🦄', 'unicorn'], ['🐝', 'bee'], ['🐛', 'bug caterpillar'],
      ['🦋', 'butterfly'], ['🐌', 'snail'], ['🐞', 'ladybug'], ['🐢', 'turtle'],
      ['🐍', 'snake'], ['🐙', 'octopus'], ['🦀', 'crab'], ['🐠', 'fish'],
      ['🐬', 'dolphin'], ['🐳', 'whale'], ['🦈', 'shark'], ['🐘', 'elephant']
    ]
  },
  {
    id: 'food',
    label: 'Food',
    icon: '🍕',
    emojis: [
      ['🍕', 'pizza'], ['🍔', 'burger hamburger'], ['🍟', 'fries'], ['🌭', 'hotdog'],
      ['🍿', 'popcorn'], ['🥓', 'bacon'], ['🥚', 'egg'], ['🍳', 'cooking'],
      ['🥞', 'pancakes'], ['🥨', 'pretzel'], ['🧀', 'cheese'], ['🍗', 'chicken leg'],
      ['🌮', 'taco'], ['🌯', 'burrito'], ['🥗', 'salad'], ['🍝', 'pasta spaghetti'],
      ['🍜', 'ramen noodles'], ['🍣', 'sushi'], ['🍱', 'bento'], ['🍤', 'shrimp'],
      ['🍩', 'donut'], ['🍪', 'cookie'], ['🎂', 'cake birthday'], ['🍰', 'cake slice'],
      ['🧁', 'cupcake'], ['🍫', 'chocolate'], ['🍬', 'candy'], ['🍭', 'lollipop'],
      ['🍦', 'ice cream'], ['☕', 'coffee tea'], ['🍵', 'tea'], ['🧋', 'boba bubble tea'],
      ['🍺', 'beer'], ['🍻', 'cheers beers'], ['🥂', 'champagne cheers'], ['🍷', 'wine']
    ]
  },
  {
    id: 'fun',
    label: 'Fun',
    icon: '⚽',
    emojis: [
      ['⚽', 'soccer football'], ['🏀', 'basketball'], ['🏈', 'football'], ['⚾', 'baseball'],
      ['🎾', 'tennis'], ['🏐', 'volleyball'], ['🎱', 'pool 8 ball'], ['🏓', 'ping pong'],
      ['🥊', 'boxing glove'], ['🎮', 'game controller gaming'], ['🕹️', 'joystick arcade'],
      ['🎲', 'dice game'], ['🎯', 'target bullseye'], ['🎵', 'music note'], ['🎶', 'music notes'],
      ['🎸', 'guitar'], ['🎤', 'microphone sing'], ['🎧', 'headphones'], ['🚀', 'rocket launch'],
      ['✈️', 'plane airplane'], ['🏆', 'trophy win'], ['🥇', 'gold medal first'], ['⚡', 'lightning bolt'],
      ['🌈', 'rainbow'], ['☀️', 'sun sunny'], ['🌙', 'moon night'], ['⛄', 'snowman'],
      ['❄️', 'snowflake cold'], ['🎁', 'gift present'], ['🎈', 'balloon'], ['💎', 'diamond gem'],
      ['🔑', 'key'], ['💡', 'idea lightbulb'], ['📌', 'pin'], ['📎', 'paperclip'],
      ['✅', 'check done'], ['❌', 'cross no'], ['❓', 'question'], ['❗', 'exclamation'],
      ['💤', 'zzz sleep'], ['💬', 'speech bubble']
    ]
  }
];

const ALL_EMOJIS = EMOJI_CATEGORIES.flatMap(cat => cat.emojis.map(([char, keywords]) => ({ char, keywords, category: cat.id })));

export function searchEmojis(query, categoryId) {
  const q = String(query || '').trim().toLowerCase();
  const pool = categoryId && categoryId !== 'all'
    ? ALL_EMOJIS.filter(e => e.category === categoryId)
    : ALL_EMOJIS;
  if (!q) return pool;
  return pool.filter(e => e.keywords.includes(q) || e.char === q);
}
