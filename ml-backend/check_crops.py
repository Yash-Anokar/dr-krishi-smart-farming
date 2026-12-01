import pandas as pd

df = pd.read_csv('fertilizer_data.csv.csv')
crop_col = [col for col in df.columns if 'crop' in col.lower()][0]
print(df[crop_col].unique())