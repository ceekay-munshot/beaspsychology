// Stocks & trades: pick one stock to see its chart and story, with the full list of trades below.
import type { AppData } from '../../lib/types';
import StockByStock from '../timing/StockByStock';
import TradeBook from '../book/TradeBook';

export default function StocksTrades({ data }: { data: AppData }) {
  return (
    <div>
      <StockByStock data={data} />
      <div className="mt-4">
        <TradeBook data={data} embedded />
      </div>
    </div>
  );
}
