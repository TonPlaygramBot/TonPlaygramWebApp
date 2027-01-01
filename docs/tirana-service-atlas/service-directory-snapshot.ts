import {WORLD as career} from './src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from './src/games/tiranastreets/shared/world.mjs';
import {cityShops} from './src/games/tirana-city-source/shopDirectory';
console.log(JSON.stringify({career:cityShops(career).shops,racing:cityShops(racing).shops}));
