import { After, Given } from '@cucumber/cucumber';

import { suite } from './utils/index.js';

Given('today is {string}', function (day: string) {
  suite().clock.pinDay(day);
});

Given('{int} minutes pass', function (minutes: number) {
  suite().clock.advanceMinutes(minutes);
});

After(function () {
  suite().clock.unpin();
});
