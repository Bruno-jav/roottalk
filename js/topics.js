// Short speaking topics, one subject each. Merged with the open questions in questions.js;
// the page shuffles everything and uses each one once before any repeats.
window.TOPICS = {
  Countries: [
    'Life in Japan', 'Why people visit Italy', 'A day in Singapore', 'Snow in Canada', 'The deserts of Egypt',
    'Brazil and football', 'Island life in Fiji', 'The fjords of Norway', 'Markets in Morocco', 'Kenya and its wildlife',
    'Mountains of Nepal', 'Tea in China', 'The beaches of Australia', 'Iceland and its volcanoes', 'Coffee in Ethiopia',
    'Old towns of Portugal', 'Mexico and its colours', 'Trains in Switzerland', 'The lakes of Finland', 'Rice fields of Vietnam',
    'A country you want to visit', 'Your own country to a stranger', 'Living abroad', 'The city you grew up in', 'A border you crossed',
    'Learning about a new culture', 'Your dream road trip', 'The smallest countries', 'Countries with many languages', 'Travelling on a budget',
    'A place that surprised you', 'Villages or big cities', 'A famous landmark', 'Getting lost abroad', 'Souvenirs worth keeping'
  ],
  Food: [
    'Your favourite street food', 'Breakfast around the world', 'A dish your family makes', 'Spicy food', 'Cooking for friends',
    'Rice in every meal', 'The best fruit', 'Eating out or eating in', 'Coffee or tea', 'A food you hated as a child',
    'Learning to cook', 'Food at festivals', 'Sweets and desserts', 'Vegetarian food', 'Food from your grandparents',
    'Night markets', 'The perfect sandwich', 'Fast food', 'A meal you will never forget', 'Growing your own vegetables',
    'Bread around the world', 'Food and memories', 'Eating with your hands', 'School lunches', 'Picnics',
    'Too much sugar', 'A recipe you could teach', 'Food waste', 'Soup on a cold day', 'Food on long journeys',
    'Cooking shows', 'Local food or foreign food', 'Fruit in season', 'Snacks at work', 'A restaurant you love'
  ],
  Nature: [
    'Rain', 'The ocean', 'A walk in the forest', 'Why trees matter', 'Mountains or beaches',
    'Your favourite season', 'Birds outside your window', 'Rivers', 'A storm you remember', 'Gardens',
    'The night sky', 'Sunrise or sunset', 'Wild animals', 'Pets', 'Flowers',
    'Deserts', 'Bees', 'Caves', 'Waterfalls', 'Living near nature',
    'Clean air', 'Planting a tree', 'Insects', 'The moon', 'Islands',
    'Farms', 'Snow', 'Saving the forests', 'Climbing a hill', 'The sound of nature',
    'A national park', 'Weather and mood', 'Rainforests', 'Coral reefs', 'Camping outdoors'
  ],
  Science: [
    'Why the sky is blue', 'Space travel', 'Life on other planets', 'How the brain learns', 'Electricity',
    'Gravity', 'The human heart', 'Volcanoes', 'Earthquakes', 'DNA',
    'Why we sleep', 'Vaccines', 'Black holes', 'The speed of light', 'Recycling',
    'Solar power', 'How plants grow', 'Dinosaurs', 'Weather forecasts', 'Magnets',
    'The water cycle', 'Microscopes', 'A famous scientist', 'Experiments at school', 'Why ice floats',
    'The human eye', 'Rockets', 'Germs', 'Chemistry in the kitchen', 'How bees make honey',
    'Robots in hospitals', 'The age of the universe', 'Sound', 'Climate change', 'Fossils'
  ],
  History: [
    'Ancient Egypt', 'The Roman Empire', 'The first cars', 'How writing began', 'The Silk Road',
    'Old castles', 'The printing press', 'Life before electricity', 'The first flight', 'Ancient Greece',
    'Explorers at sea', 'The history of your town', 'Inventions that changed life', 'Old maps', 'Kings and queens',
    'The moon landing', 'Life a hundred years ago', 'Trains in history', 'The history of money', 'Ancient wonders',
    'Your family history', 'Old photographs', 'Museums', 'The Olympic Games', 'The history of tea',
    'The first computers', 'Old toys', 'How people travelled long ago', 'Pyramids', 'Lessons from history',
    'The history of football', 'Libraries', 'Writing letters', 'A person from history you admire', 'Ancient medicine'
  ],
  Culture: [
    'Your favourite festival', 'Music you love', 'A film you watched twice', 'Weddings', 'Dance',
    'Books that changed you', 'Traditional clothes', 'Art in public places', 'Learning a language', 'Birthdays',
    'Folk tales', 'Street art', 'Handicrafts', 'Theatre', 'Greetings around the world',
    'New Year traditions', 'Family dinners', 'Proverbs', 'Comic books', 'Concerts',
    'Photography', 'Fashion', 'Board games', 'Poetry', 'Gifts',
    'Superstitions', 'Sports fans', 'Your favourite singer', 'Cartoons from childhood', 'Manners at the table',
    'Holidays at home', 'Painting', 'Old songs', 'Your favourite book character', 'Customs that surprised you'
  ],
  Technology: [
    'Your phone', 'Social media', 'Artificial intelligence', 'Video games', 'Online shopping',
    'Electric cars', 'Working from home', 'The internet', 'Smart watches', 'Learning online',
    'Robots at home', 'Self driving cars', 'Apps you use every day', 'Screen time', 'Video calls',
    'Online privacy', 'Drones', '3D printing', 'Technology in farming', 'Space satellites',
    'Taking photos with phones', 'Streaming films', 'Passwords', 'Digital money', 'Virtual reality',
    'Technology for old people', 'Tech in classrooms', 'Fixing things yourself', 'Gadgets you regret buying', 'Life without the internet',
    'Coding', 'Smart homes', 'Music apps', 'Online news', 'The future of computers'
  ],
  'Daily life': [
    'Your morning routine', 'Your best friend', 'Your job', 'Weekends', 'Your home',
    'Getting to work', 'Shopping', 'Cleaning', 'Sleep', 'Exercise',
    'A hobby you enjoy', 'Your neighbourhood', 'Holidays', 'Saving money', 'Your family',
    'A normal Sunday', 'Being late', 'Rainy days', 'Keeping a diary', 'Doing the laundry',
    'Your favourite place to relax', 'Public transport', 'Waiting in queues', 'Your desk', 'Your favourite day of the week',
    'Your evening routine', 'Making friends as an adult', 'A good teacher', 'Your school days', 'Helping others',
    'Things that make you happy', 'Your plans for next year', 'A habit you want to build', 'Talking to strangers', 'A small win today'
  ],
  'Big questions': [
    'What makes a good life', 'Is money important', 'What is friendship', 'Can people change', 'What is success',
    'Why we tell stories', 'Is it good to be busy', 'What makes a home', 'Should school be longer', 'Is the past better than now',
    'What makes people kind', 'Do we need rules', 'Is it better to plan or go with the flow', 'What is fair', 'Why we laugh',
    'Can machines think', 'What would you change in the world', 'Is it better to be early', 'Why people travel', 'What is freedom',
    'Should everyone learn to cook', 'What makes a leader', 'Is failure useful', 'Why do we remember some days', 'What is courage',
    'City life or country life', 'Is honesty always best', 'What is beauty', 'Why learn history', 'What will life be like in 50 years',
    'Should animals have rights', 'Is it good to be alone sometimes', 'What makes work meaningful', 'Why do we dream', 'What do you want to be remembered for'
  ]
};
