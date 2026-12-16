#include <cstdio>

int main() {
    int n;
    if (std::scanf("%d", &n) != 1) return 1;
    long long total = 0;
    for (int i = 0; i < n; ++i) {
        int value;
        if (std::scanf("%d", &value) != 1) return 1;
        total += value;
    }
    std::printf("%lld\n", total);
}
