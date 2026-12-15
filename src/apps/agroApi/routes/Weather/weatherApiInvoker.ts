import { makeInvoker } from 'awilix-express';

import type {
  GetForecastController,
  GetHistoryController
} from '../../controllers/Weather/index.js';

const api = ({
  getForecastController,
  getHistoryController
}: {
  getForecastController: GetForecastController;
  getHistoryController: GetHistoryController;
}) => ({
  getWeatherForecast: getForecastController.run,
  getWeatherHistory: getHistoryController.run
});

export const weatherApiInvoker = makeInvoker(api);
